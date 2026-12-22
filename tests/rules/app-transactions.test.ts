// Runs the app's own spin(), reroll(), saveSubmission(), flipCard() and saveRatings() transactions against the rules, as a check that the
// two agree.
import { type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, Timestamp, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { deadlineOptions } from '@/domain'
import { flipCard } from '@/firebase/flip'
import { saveRatings } from '@/firebase/rate'
import { reroll } from '@/firebase/reroll'
import { spin } from '@/firebase/spin'
import { saveSubmission } from '@/firebase/submit'
import { dbAs, G, seed, setupEnv } from './helpers.ts'

const current = vi.hoisted(() => ({ db: null as Firestore | null }))
vi.mock('@/firebase/index', () => ({
  get db() {
    return current.db
  },
  groupId: 'test-group',
}))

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
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await db
      .doc(`groups/${G}/members/bob`)
      .set({ displayName: 'Bob', colour: '#2471a3', joinedAt: Timestamp.now() })
    await db.doc(`groups/${G}`).update({ memberIds: ['alice', 'bob'] })
  })
})

const tz = 'Africa/Johannesburg'

describe("the app's spin()", () => {
  it('passes the rules and moves the turn on', async () => {
    current.db = dbAs(env, 'alice')
    const { thisSunday, sundayAfter } = deadlineOptions(new Date(), tz)

    const first = await spin('alice', thisSunday)
    expect(first.roundId).toBe('1')

    // Nobody submitted, so round 1 only lets the next spin through once its deadline has passed.
    current.db = dbAs(env, 'bob')
    await expect(spin('bob', sundayAfter)).rejects.toThrow('No songs are in yet')
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}/rounds/1`)
        .update({ deadline: Timestamp.fromMillis(Date.now() - 60_000) })
    })
    const second = await spin('bob', sundayAfter)
    expect(second.roundId).toBe('2')
    expect(second.country).not.toBe(first.country)

    const group = (await getDoc(doc(current.db, `groups/${G}`))).data()
    expect(group?.state).toEqual({
      currentRoundId: '2',
      nextSpinnerId: 'alice',
      cycle: 1,
      playedThisCycle: [first.country, second.country],
    })
  })

  it('refuses a spin out of turn', async () => {
    current.db = dbAs(env, 'bob')
    await expect(spin('bob', deadlineOptions(new Date(), tz).default)).rejects.toThrow(
      "It's not your turn",
    )
  })
})

describe("the app's reroll()", () => {
  it('passes the rules and rejects the old country', async () => {
    current.db = dbAs(env, 'alice')
    const { country: first } = await spin('alice', deadlineOptions(new Date(), tz).default)
    const { country: second } = await reroll('alice')
    const { country: third } = await reroll('alice')
    expect(new Set([first, second, third]).size).toBe(3)

    const round = (await getDoc(doc(current.db, `groups/${G}/rounds/1`))).data()
    expect(round?.country).toBe(third)
    expect(round?.rerolls).toEqual([first, second])

    const season = round?.season
    const record = (
      await getDoc(doc(current.db, `groups/${G}/seasons/${season}/memberSeason/alice`))
    ).data()
    expect(record).toEqual({ rerollsUsed: 2, rejected: [first, second] })

    const group = (await getDoc(doc(current.db, `groups/${G}`))).data()
    expect(group?.state.playedThisCycle).toEqual([third])
  })

  it('refuses anyone but the spinner', async () => {
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    current.db = dbAs(env, 'bob')
    await expect(reroll('bob')).rejects.toThrow('Only the spinner can re-roll')
  })
})

describe("the app's saveSubmission()", () => {
  const song = {
    link: 'https://youtu.be/abc',
    title: 'Pata Pata',
    artist: 'Miriam Makeba',
    notes: '',
    tags: [],
    year: null,
    foundHow: '',
  }
  const status = async () =>
    (await getDoc(doc(current.db!, `groups/${G}/rounds/1`))).data()?.submissionStatus.bob

  async function passDeadline() {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}/rounds/1`)
        .update({ deadline: Timestamp.fromMillis(Date.now() - 60_000) })
    })
  }

  beforeEach(async () => {
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    current.db = dbAs(env, 'bob')
  })

  it('submits on time, then edits without changing the status', async () => {
    expect(await saveSubmission('bob', '1', song)).toEqual({ created: true, late: false })
    const first = await status()
    expect(first.late).toBe(false)

    await passDeadline()
    expect(await saveSubmission('bob', '1', { ...song, notes: 'Sung in Xhosa' })).toEqual({
      created: false,
      late: false,
    })
    expect(await status()).toEqual(first)
  })

  it('marks the song late when it changes after the deadline', async () => {
    await saveSubmission('bob', '1', song)
    await passDeadline()
    expect(await saveSubmission('bob', '1', { ...song, title: 'Malaika' })).toEqual({
      created: false,
      late: true,
    })
    expect((await status()).late).toBe(true)
  })

  it('submits late after the deadline', async () => {
    await passDeadline()
    expect(await saveSubmission('bob', '1', song)).toEqual({ created: true, late: true })
  })

  it('refuses a round that is no longer current', async () => {
    await expect(saveSubmission('bob', '0', song)).rejects.toThrow('This round has closed')
  })
})

describe("the app's flipCard()", () => {
  const song = {
    link: 'https://youtu.be/abc',
    title: 'Pata Pata',
    artist: 'Miriam Makeba',
    notes: '',
    tags: [],
    year: null,
    foundHow: '',
  }

  beforeEach(async () => {
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    current.db = dbAs(env, 'bob')
    await saveSubmission('bob', '1', song)
    current.db = dbAs(env, 'alice')
  })

  it("flips someone else's card, making their song readable", async () => {
    await flipCard('1', 'bob')
    const round = (await getDoc(doc(current.db!, `groups/${G}/rounds/1`))).data()
    expect(round?.flipped).toEqual({ bob: true })
    const sub = (await getDoc(doc(current.db!, `groups/${G}/rounds/1/submissions/bob`))).data()
    expect(sub?.title).toBe('Pata Pata')
    expect(sub?.flippedAt).toBeInstanceOf(Timestamp)
  })

  it('does nothing for a card that is already flipped', async () => {
    await flipCard('1', 'bob')
    await expect(flipCard('1', 'bob')).resolves.toBeUndefined()
  })

  it('refuses a round that is no longer current', async () => {
    await expect(flipCard('0', 'bob')).rejects.toThrow('This round has closed')
  })
})

describe("the app's saveRatings()", () => {
  const song = {
    link: 'https://youtu.be/abc',
    title: 'Pata Pata',
    artist: 'Miriam Makeba',
    notes: '',
    tags: [],
    year: null,
    foundHow: '',
  }
  const stars = { vibe: 4, discovery: 5, place: 3, replay: 2 }
  const round = async () => (await getDoc(doc(current.db!, `groups/${G}/rounds/1`))).data()

  beforeEach(async () => {
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    await saveSubmission('alice', '1', song)
    current.db = dbAs(env, 'bob')
    await saveSubmission('bob', '1', song)
    await flipCard('1', 'alice')
    await flipCard('1', 'bob')
  })

  it('passes the rules, and the second rater reveals', async () => {
    current.db = dbAs(env, 'alice')
    await saveRatings('1', 'alice', { bob: stars })
    expect(await round()).toMatchObject({ ratedBy: { alice: true }, ratingsRevealed: false })

    current.db = dbAs(env, 'bob')
    await saveRatings('1', 'bob', { alice: stars })
    expect(await round()).toMatchObject({
      ratedBy: { alice: true, bob: true },
      ratingsRevealed: true,
    })
    const alices = (await getDoc(doc(current.db, `groups/${G}/rounds/1/ratings/alice`))).data()
    expect(alices?.scores).toEqual({ bob: stars })
  })

  it('lets a rating be edited', async () => {
    current.db = dbAs(env, 'alice')
    await saveRatings('1', 'alice', { bob: stars })
    await saveRatings('1', 'alice', { bob: { ...stars, vibe: 1 } })
    const mine = (await getDoc(doc(current.db, `groups/${G}/rounds/1/ratings/alice`))).data()
    expect(mine?.scores.bob.vibe).toBe(1)
  })

  it('refuses incomplete scores before writing', async () => {
    current.db = dbAs(env, 'alice')
    await expect(saveRatings('1', 'alice', { bob: { vibe: 4 } })).rejects.toThrow(
      'Give every song a score',
    )
  })
})
