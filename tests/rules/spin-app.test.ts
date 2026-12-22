// Runs the app's own spin() transaction against the rules, as a check that the two agree.
import { type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, Timestamp, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { deadlineOptions } from '@/domain'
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
