import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, updateDoc } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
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
  // Alice is an admin; Bob and Cara are members who aren't.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx
      .firestore()
      .doc(`groups/${G}`)
      .update({ memberIds: ['alice', 'bob', 'cara'], adminIds: ['alice'] })
  })
})

const update = (uid: string | null, data: Record<string, unknown>) =>
  updateDoc(doc(dbAs(env, uid), `groups/${G}`), data)

describe('changing the turn order', () => {
  it('lets any member put the same members in another order', async () => {
    await assertSucceeds(update('bob', { memberIds: ['cara', 'alice', 'bob'] }))
    await assertSucceeds(update('alice', { memberIds: ['bob', 'alice', 'cara'] }))
  })

  it('refuses non-members and signed-out visitors', async () => {
    await assertFails(update('mallory', { memberIds: ['cara', 'alice', 'bob'] }))
    await assertFails(update(null, { memberIds: ['cara', 'alice', 'bob'] }))
  })

  it('refuses adding, dropping, swapping or repeating anyone', async () => {
    await assertFails(update('bob', { memberIds: ['cara', 'alice', 'bob', 'mallory'] }))
    await assertFails(update('bob', { memberIds: ['cara', 'bob'] }))
    await assertFails(update('bob', { memberIds: ['cara', 'mallory', 'bob'] }))
    await assertFails(update('bob', { memberIds: ['cara', 'bob', 'bob'] }))
    await assertFails(update('bob', { memberIds: ['cara', 'alice', 'bob', 'bob'] }))
  })

  it('changes nothing else alongside, not even who is next', async () => {
    const memberIds = ['cara', 'alice', 'bob']
    await assertFails(update('bob', { memberIds, 'state.nextSpinnerId': 'bob' }))
    await assertFails(update('alice', { memberIds, 'state.nextSpinnerId': 'bob' }))
    await assertFails(update('bob', { memberIds, name: 'Ours' }))
  })
})
