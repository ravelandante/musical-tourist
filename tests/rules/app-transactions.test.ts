// Runs the app's own spin() and reroll() transactions against the rules, as a check that the
// two agree.
import { type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, Timestamp, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { deadlineOptions } from '@/domain'
import { reroll } from '@/firebase/reroll'
import { spin } from '@/firebase/spin'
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

    current.db = dbAs(env, 'bob')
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
