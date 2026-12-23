import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, serverTimestamp, Timestamp, writeBatch, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { dbAs, G, seed, setupEnv } from './helpers.ts'

let env: RulesTestEnvironment

const HOUR_MS = 60 * 60 * 1000
const SEASON = new Date(Date.now() + 2 * HOUR_MS).getUTCFullYear()
const SEASON_PATH = `groups/${G}/seasons/${SEASON}/memberSeason/alice`

beforeAll(async () => {
  env = await setupEnv()
})
afterAll(async () => {
  await env.cleanup()
})
beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  await seedRound({})
})

async function setDocs(docs: Record<string, Record<string, unknown>>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const [path, data] of Object.entries(docs)) await ctx.firestore().doc(path).set(data)
  })
}

/** Alice spun round 1 (ZA) just now; it's bob's turn next. */
async function seedRound(round: Record<string, unknown>, played = ['ZA']) {
  await setDocs({
    [`groups/${G}/members/bob`]: {
      displayName: 'Bob',
      colour: '#2471a3',
      joinedAt: Timestamp.now(),
    },
    [`groups/${G}/rounds/1`]: {
      number: 1,
      season: SEASON,
      spinnerId: 'alice',
      turnIndex: 0,
      spunAt: Timestamp.now(),
      deadline: Timestamp.fromMillis(Date.now() + 7 * 24 * HOUR_MS),
      country: 'ZA',
      rerolls: [],
      submissionStatus: {},
      flipped: {},
      ratedBy: {},
      ratingsRevealed: false,
      ...round,
    },
  })
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx
      .firestore()
      .doc(`groups/${G}`)
      .update({
        memberIds: ['alice', 'bob'],
        state: { currentRoundId: '1', nextSpinnerId: 'bob', cycle: 1, playedThisCycle: played },
      })
  })
}

interface RerollOptions {
  roundId?: string
  country?: string
  /** What the round's rerolls and the season record held before. */
  previousRerolls?: string[]
  previousRejected?: string[]
  previousUsed?: number
  round?: Record<string, unknown>
  season?: Record<string, unknown>
  seasonPath?: string
  played?: string[]
  skip?: 'round' | 'season' | 'group'
}

/** The batch the app runs to re-roll ZA to FR, with knobs for breaking it. */
function rerollBatch(db: Firestore, opts: RerollOptions = {}) {
  const country = opts.country ?? 'FR'
  const batch = writeBatch(db)
  if (opts.skip !== 'round') {
    batch.update(doc(db, `groups/${G}/rounds/${opts.roundId ?? '1'}`), {
      country,
      rerolls: [...(opts.previousRerolls ?? []), 'ZA'],
      lastRerolledAt: serverTimestamp(),
      ...opts.round,
    })
  }
  if (opts.skip !== 'season') {
    batch.set(doc(db, opts.seasonPath ?? SEASON_PATH), {
      rerollsUsed: (opts.previousUsed ?? 0) + 1,
      rejected: [...(opts.previousRejected ?? []), 'ZA'],
      ...opts.season,
    })
  }
  if (opts.skip !== 'group') {
    batch.update(doc(db, `groups/${G}`), { 'state.playedThisCycle': opts.played ?? [country] })
  }
  return batch.commit()
}

const alice = () => dbAs(env, 'alice')

describe('re-rolling', () => {
  it('lets the spinner re-roll', async () => {
    await assertSucceeds(rerollBatch(alice()))
  })

  it('adds to an existing season record', async () => {
    await seedRound({ rerolls: ['DE'] })
    await setDocs({ [SEASON_PATH]: { rerollsUsed: 1, rejected: ['DE'] } })
    await assertSucceeds(
      rerollBatch(alice(), { previousRerolls: ['DE'], previousRejected: ['DE'], previousUsed: 1 }),
    )
  })

  it('refuses anyone but the spinner', async () => {
    await assertFails(
      rerollBatch(dbAs(env, 'bob'), {
        seasonPath: `groups/${G}/seasons/${SEASON}/memberSeason/bob`,
      }),
    )
  })

  it('refuses non-members', async () => {
    await assertFails(rerollBatch(dbAs(env, 'mallory')))
  })

  it('closes after the re-roll window', async () => {
    await seedRound({ spunAt: Timestamp.fromMillis(Date.now() - 61 * 60 * 1000) })
    await assertFails(rerollBatch(alice()))
  })

  it('stops after 5 re-rolls in a season', async () => {
    const rejected = ['DE', 'GB', 'IT', 'ES', 'PT']
    await seedRound({ rerolls: rejected })
    await setDocs({ [SEASON_PATH]: { rerollsUsed: 5, rejected } })
    await assertFails(
      rerollBatch(alice(), {
        previousRerolls: rejected,
        previousRejected: rejected,
        previousUsed: 5,
      }),
    )
  })

  it("doesn't count last season's re-rolls", async () => {
    const rejected = ['DE', 'GB', 'IT', 'ES', 'PT']
    await setDocs({
      [`groups/${G}/seasons/${SEASON - 1}/memberSeason/alice`]: { rerollsUsed: 5, rejected },
    })
    await assertSucceeds(rerollBatch(alice()))
  })

  it('is closed once anyone has submitted', async () => {
    await seedRound({ submissionStatus: { bob: { at: Timestamp.now(), late: false } } })
    await assertFails(rerollBatch(alice()))
  })

  it('only works on the current round', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`groups/${G}`).update({ 'state.currentRoundId': '2' })
    })
    await assertFails(rerollBatch(alice()))
  })

  it('needs all three writes', async () => {
    await assertFails(rerollBatch(alice(), { skip: 'round' }))
    await assertFails(rerollBatch(alice(), { skip: 'season' }))
    await assertFails(rerollBatch(alice(), { skip: 'group' }))
  })
})

describe('the new country', () => {
  it('must not be the one just rejected', async () => {
    await assertFails(rerollBatch(alice(), { country: 'ZA', played: ['ZA'] }))
  })

  it('must not be one rejected earlier this season', async () => {
    await seedRound({ rerolls: ['FR'] })
    await setDocs({ [SEASON_PATH]: { rerollsUsed: 1, rejected: ['FR'] } })
    await assertFails(
      rerollBatch(alice(), { previousRerolls: ['FR'], previousRejected: ['FR'], previousUsed: 1 }),
    )
  })

  it('must not have been played this cycle', async () => {
    await seedRound({}, ['FR', 'ZA'])
    await assertFails(rerollBatch(alice(), { played: ['FR', 'FR'] }))
    await assertSucceeds(rerollBatch(alice(), { country: 'DE', played: ['FR', 'DE'] }))
  })

  it('must be a known code', async () => {
    await assertFails(rerollBatch(alice(), { country: 'XX', played: ['XX'] }))
  })
})

describe('the writes', () => {
  it('only change the country and the re-roll record on the round', async () => {
    const db = alice()
    await assertFails(rerollBatch(db, { round: { deadline: Timestamp.now() } }))
    await assertFails(rerollBatch(db, { round: { rerolls: [] } }))
    // Not now(), which can land on the server's own millisecond.
    const clientTime = Timestamp.fromMillis(Date.now() - 1000)
    await assertFails(rerollBatch(db, { round: { lastRerolledAt: clientTime } }))
  })

  it('count exactly one re-roll and reject the old country', async () => {
    const db = alice()
    await assertFails(rerollBatch(db, { season: { rerollsUsed: 2 } }))
    await assertFails(rerollBatch(db, { season: { rejected: [] } }))
    await assertFails(rerollBatch(db, { season: { rejected: ['DE'] } }))
    await assertFails(rerollBatch(db, { season: { extra: 1 } }))
  })

  it("go to the round's season", async () => {
    await assertFails(
      rerollBatch(alice(), {
        seasonPath: `groups/${G}/seasons/${SEASON - 1}/memberSeason/alice`,
      }),
    )
  })

  it('put the old country back into the pool', async () => {
    const db = alice()
    await assertFails(rerollBatch(db, { played: ['ZA', 'FR'] }))
    await assertFails(rerollBatch(db, { played: ['ZA'] }))
    await assertFails(rerollBatch(db, { played: [] }))
  })

  it("can't be used to change a season record on their own", async () => {
    const db = alice()
    await assertFails(
      writeBatch(db).set(doc(db, SEASON_PATH), { rerollsUsed: 0, rejected: [] }).commit(),
    )
  })
})
