import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  doc,
  getDoc,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import countries from '../../src/data/countries.json' with { type: 'json' }
import { DEFAULT_RATING_CATEGORIES } from '@/domain/rating'
import { dbAs, G, seed, setupEnv } from './helpers.ts'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await setupEnv()
})
afterAll(async () => {
  await env.cleanup()
})
beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  await setDocs({
    [`groups/${G}/members/bob`]: {
      displayName: 'Bob',
      colour: '#2471a3',
      joinedAt: Timestamp.now(),
    },
  })
  await setGroupFields({ memberIds: ['alice', 'bob'] })
})

const ALL = countries.map((c) => c.code)
const HOUR_MS = 60 * 60 * 1000
const WEEK_MS = 7 * 24 * HOUR_MS
/** The first Sunday 16:00 SAST (14:00 UTC) after the epoch, in ms. */
const FIRST_SUNDAY_DEADLINE = 309600000

/** The first Sunday 16:00 SAST after now, plus `weeks` weeks. */
function sundayDeadline(weeks = 0): Timestamp {
  const now = Date.now()
  let t = FIRST_SUNDAY_DEADLINE + Math.ceil((now - FIRST_SUNDAY_DEADLINE) / WEEK_MS) * WEEK_MS
  if (t <= now) t += WEEK_MS
  return Timestamp.fromMillis(t + weeks * WEEK_MS)
}

const SEASON = new Date(Date.now() + 2 * HOUR_MS).getUTCFullYear()

async function setDocs(docs: Record<string, Record<string, unknown>>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const [path, data] of Object.entries(docs)) await ctx.firestore().doc(path).set(data)
  })
}

async function setGroupFields(fields: Record<string, unknown>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc(`groups/${G}`).update(fields)
  })
}

interface SpinOptions {
  roundId?: string
  country?: string
  turnIndex?: number
  deadline?: Timestamp
  round?: Record<string, unknown>
  state?: Record<string, unknown>
  skip?: 'round' | 'group'
}

/** The batch the app runs to spin, as alice's first spin by default, with knobs for breaking it. */
function spinBatch(db: Firestore, uid: string, opts: SpinOptions = {}) {
  const roundId = opts.roundId ?? '1'
  const country = opts.country ?? 'ZA'
  const batch = writeBatch(db)
  if (opts.skip !== 'round') {
    batch.set(doc(db, `groups/${G}/rounds/${roundId}`), {
      number: Number(roundId),
      season: SEASON,
      spinnerId: uid,
      turnIndex: opts.turnIndex ?? 0,
      spunAt: serverTimestamp(),
      deadline: opts.deadline ?? sundayDeadline(1),
      country,
      rerolls: [],
      submissionStatus: {},
      flipped: {},
      ratedBy: {},
      ratingsRevealed: false,
      ratingCategories: DEFAULT_RATING_CATEGORIES,
      ...opts.round,
    })
  }
  if (opts.skip !== 'group') {
    batch.update(doc(db, `groups/${G}`), {
      state: {
        currentRoundId: roundId,
        nextSpinnerId: 'bob',
        cycle: 1,
        playedThisCycle: [country],
        ...opts.state,
      },
    })
  }
  return batch.commit()
}

describe('the first spin', () => {
  it('lets the next spinner spin', async () => {
    await assertSucceeds(spinBatch(dbAs(env, 'alice'), 'alice'))
  })

  it('accepts either deadline option', async () => {
    await assertSucceeds(spinBatch(dbAs(env, 'alice'), 'alice', { deadline: sundayDeadline(0) }))
  })

  it("needs the group's rating categories copied onto the round", async () => {
    const db = dbAs(env, 'alice')
    const cats = [{ id: 'vibe', label: 'Vibe' }]
    await assertFails(spinBatch(db, 'alice', { round: { ratingCategories: cats } }))
    await assertFails(spinBatch(db, 'alice', { round: { ratingCategories: null } }))
    await setGroupFields({ 'config.ratingCategories': cats })
    await assertFails(spinBatch(db, 'alice'))
    await assertSucceeds(spinBatch(db, 'alice', { round: { ratingCategories: cats } }))
  })

  it('refuses anyone whose turn it is not', async () => {
    await assertFails(
      spinBatch(dbAs(env, 'bob'), 'bob', { turnIndex: 1, state: { nextSpinnerId: 'alice' } }),
    )
  })

  it('refuses non-members', async () => {
    await assertFails(spinBatch(dbAs(env, 'mallory'), 'mallory'))
  })

  it('needs both halves of the batch', async () => {
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { skip: 'group' }))
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { skip: 'round' }))
  })

  it('must be round 1', async () => {
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { roundId: '2' }))
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { round: { number: 2 } }))
  })

  it('checks the turn index and the next spinner', async () => {
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { turnIndex: 1 }))
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { state: { nextSpinnerId: 'alice' } }))
  })

  it('stamps the server time and season', async () => {
    await assertFails(
      spinBatch(dbAs(env, 'alice'), 'alice', {
        // Not now(), which can land on the server's own millisecond.
        round: { spunAt: Timestamp.fromMillis(Date.now() - 1000) },
      }),
    )
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { round: { season: SEASON - 1 } }))
  })

  it('starts the round empty', async () => {
    const db = dbAs(env, 'alice')
    await assertFails(spinBatch(db, 'alice', { round: { submissionStatus: { alice: true } } }))
    await assertFails(spinBatch(db, 'alice', { round: { flipped: { alice: true } } }))
    await assertFails(spinBatch(db, 'alice', { round: { ratingsRevealed: true } }))
    await assertFails(spinBatch(db, 'alice', { round: { rerolls: [{ country: 'FR' }] } }))
    await assertFails(spinBatch(db, 'alice', { round: { extra: 1 } }))
  })

  it('only changes the group state', async () => {
    const db = dbAs(env, 'alice')
    await assertFails(spinBatch(db, 'alice', { state: { extra: 1 } }))
    const batch = writeBatch(db)
    batch.set(doc(db, `groups/${G}/rounds/1`), {
      number: 1,
      season: SEASON,
      spinnerId: 'alice',
      turnIndex: 0,
      spunAt: serverTimestamp(),
      deadline: sundayDeadline(1),
      country: 'ZA',
      rerolls: [],
      submissionStatus: {},
      flipped: {},
      ratedBy: {},
      ratingsRevealed: false,
    })
    batch.update(doc(db, `groups/${G}`), {
      'state.currentRoundId': '1',
      'state.nextSpinnerId': 'bob',
      'state.playedThisCycle': ['ZA'],
      name: 'Renamed',
    })
    await assertFails(batch.commit())
  })
})

describe('the deadline', () => {
  it('must be a Sunday at 16:00 SAST', async () => {
    const d = sundayDeadline(1).toMillis()
    for (const offset of [HOUR_MS, -HOUR_MS, 24 * HOUR_MS, 1]) {
      await assertFails(
        spinBatch(dbAs(env, 'alice'), 'alice', { deadline: Timestamp.fromMillis(d + offset) }),
      )
    }
  })

  it('must be in the next two weeks', async () => {
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { deadline: sundayDeadline(-1) }))
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { deadline: sundayDeadline(2) }))
  })

  it('must be a timestamp', async () => {
    const deadline = sundayDeadline(1).toMillis() as unknown as Timestamp
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { deadline }))
  })
})

describe('the country', () => {
  it('must be a known code', async () => {
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { country: 'XX' }))
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { country: 'AQ' }))
  })

  it('must not have been played this cycle', async () => {
    await setGroupFields({ 'state.playedThisCycle': ['ZA'] })
    await assertFails(
      spinBatch(dbAs(env, 'alice'), 'alice', { state: { playedThisCycle: ['ZA', 'ZA'] } }),
    )
    await assertSucceeds(
      spinBatch(dbAs(env, 'alice'), 'alice', {
        country: 'FR',
        state: { playedThisCycle: ['ZA', 'FR'] },
      }),
    )
  })

  it('must be added to the played list', async () => {
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { state: { playedThisCycle: [] } }))
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice', { state: { cycle: 2 } }))
  })

  it('must not be one the spinner rejected this season', async () => {
    await setDocs({
      [`groups/${G}/seasons/${SEASON}/memberSeason/alice`]: { rerollsUsed: 1, rejected: ['ZA'] },
    })
    await assertFails(spinBatch(dbAs(env, 'alice'), 'alice'))
  })

  it("ignores another member's rejections and last season's", async () => {
    await setDocs({
      [`groups/${G}/seasons/${SEASON}/memberSeason/bob`]: { rerollsUsed: 1, rejected: ['ZA'] },
      [`groups/${G}/seasons/${SEASON - 1}/memberSeason/alice`]: {
        rerollsUsed: 1,
        rejected: ['ZA'],
      },
    })
    await assertSucceeds(spinBatch(dbAs(env, 'alice'), 'alice'))
  })

  it('allows a rejected country when only rejected ones are left', async () => {
    const played = ALL.filter((c) => c !== 'ZA' && c !== 'FR')
    await setGroupFields({ 'state.playedThisCycle': played })
    await setDocs({
      [`groups/${G}/seasons/${SEASON}/memberSeason/alice`]: {
        rerollsUsed: 2,
        rejected: ['ZA', 'FR'],
      },
    })
    await assertSucceeds(
      spinBatch(dbAs(env, 'alice'), 'alice', { state: { playedThisCycle: [...played, 'ZA'] } }),
    )
  })

  it('refuses a rejected country while others are left', async () => {
    const played = ALL.filter((c) => c !== 'ZA' && c !== 'FR')
    await setGroupFields({ 'state.playedThisCycle': played })
    await setDocs({
      [`groups/${G}/seasons/${SEASON}/memberSeason/alice`]: { rerollsUsed: 1, rejected: ['ZA'] },
    })
    await assertFails(
      spinBatch(dbAs(env, 'alice'), 'alice', { state: { playedThisCycle: [...played, 'ZA'] } }),
    )
  })
})

describe('the refill', () => {
  beforeEach(async () => {
    await setGroupFields({ 'state.playedThisCycle': ALL })
  })

  it('starts a new cycle once everything is played', async () => {
    await assertSucceeds(
      spinBatch(dbAs(env, 'alice'), 'alice', { state: { playedThisCycle: ['ZA'], cycle: 2 } }),
    )
  })

  it('must reset the played list and bump the cycle', async () => {
    const db = dbAs(env, 'alice')
    await assertFails(spinBatch(db, 'alice', { state: { playedThisCycle: [...ALL, 'ZA'] } }))
    await assertFails(spinBatch(db, 'alice', { state: { playedThisCycle: ['ZA'], cycle: 1 } }))
    await assertFails(spinBatch(db, 'alice', { state: { playedThisCycle: ['ZA'], cycle: 3 } }))
  })

  it("still avoids the spinner's rejections", async () => {
    await setDocs({
      [`groups/${G}/seasons/${SEASON}/memberSeason/alice`]: { rerollsUsed: 1, rejected: ['ZA'] },
    })
    await assertFails(
      spinBatch(dbAs(env, 'alice'), 'alice', { state: { playedThisCycle: ['ZA'], cycle: 2 } }),
    )
  })
})

describe('a later spin', () => {
  /** Round 1 was alice's, and its deadline has passed; it's bob's turn for round 2. */
  async function seedRound1(round: Record<string, unknown>) {
    await setDocs({
      [`groups/${G}/rounds/1`]: {
        number: 1,
        season: SEASON,
        spinnerId: 'alice',
        turnIndex: 0,
        spunAt: Timestamp.fromMillis(Date.now() - WEEK_MS),
        deadline: Timestamp.fromMillis(Date.now() - HOUR_MS),
        country: 'ZA',
        rerolls: [],
        submissionStatus: {},
        flipped: {},
        ratedBy: {},
        ratingsRevealed: false,
        ...round,
      },
    })
    await setGroupFields({
      state: { currentRoundId: '1', nextSpinnerId: 'bob', cycle: 1, playedThisCycle: ['ZA'] },
    })
  }

  const bobSpins = (opts: SpinOptions = {}) =>
    spinBatch(dbAs(env, 'bob'), 'bob', {
      roundId: '2',
      country: 'FR',
      turnIndex: 1,
      ...opts,
      state: { nextSpinnerId: 'alice', playedThisCycle: ['ZA', 'FR'], ...opts.state },
    })

  const submitted = { alice: { late: false }, bob: { late: true } }

  it('waits until every card is flipped', async () => {
    await seedRound1({ submissionStatus: submitted, flipped: { alice: true } })
    await assertFails(bobSpins())
  })

  it('goes ahead once every card is flipped', async () => {
    await seedRound1({ submissionStatus: submitted, flipped: { alice: true, bob: true } })
    await assertSucceeds(bobSpins())
  })

  it('goes ahead before the deadline once every card is flipped', async () => {
    await seedRound1({
      submissionStatus: submitted,
      flipped: { alice: true, bob: true },
      deadline: sundayDeadline(0),
    })
    await assertSucceeds(bobSpins())
  })

  it('waits for the deadline if nobody submitted', async () => {
    await seedRound1({ deadline: sundayDeadline(0) })
    await assertFails(bobSpins())
  })

  it('goes ahead if nobody submitted and the deadline has passed', async () => {
    await seedRound1({})
    await assertSucceeds(bobSpins())
  })

  it('still waits for face-down cards after the deadline', async () => {
    await seedRound1({ submissionStatus: submitted, flipped: { alice: true } })
    await assertFails(bobSpins())
  })

  it('wraps the turn order back to the first member', async () => {
    await seedRound1({})
    await assertFails(bobSpins({ state: { nextSpinnerId: 'bob' } }))
  })

  it('must be the next round number', async () => {
    await seedRound1({})
    await assertFails(bobSpins({ roundId: '3' }))
    await assertFails(bobSpins({ roundId: '1' }))
  })

  it('cannot be spun by the previous spinner again', async () => {
    await seedRound1({})
    await assertFails(
      spinBatch(dbAs(env, 'alice'), 'alice', {
        roundId: '2',
        country: 'FR',
        state: { playedThisCycle: ['ZA', 'FR'] },
      }),
    )
  })
})

describe('rounds', () => {
  beforeEach(async () => {
    await spinBatch(dbAs(env, 'alice'), 'alice')
  })

  it('can be read by members only', async () => {
    await assertSucceeds(getDoc(doc(dbAs(env, 'bob'), `groups/${G}/rounds/1`)))
    await assertFails(getDoc(doc(dbAs(env, 'mallory'), `groups/${G}/rounds/1`)))
  })

  it('cannot be changed or recreated', async () => {
    const db = dbAs(env, 'alice')
    await assertFails(updateDoc(doc(db, `groups/${G}/rounds/1`), { country: 'FR' }))
    await assertFails(spinBatch(db, 'alice', { country: 'FR', state: { currentRoundId: '1' } }))
  })
})

describe('member seasons', () => {
  it('can be read by members only', async () => {
    const path = `groups/${G}/seasons/${SEASON}/memberSeason/alice`
    await setDocs({ [path]: { rerollsUsed: 0, rejected: [] } })
    await assertSucceeds(getDoc(doc(dbAs(env, 'bob'), path)))
    await assertFails(getDoc(doc(dbAs(env, 'mallory'), path)))
  })
})
