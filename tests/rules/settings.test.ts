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

describe('changing the rating categories', () => {
  const cats = (...labels: string[]) => labels.map((label, i) => ({ id: `c${i}`, label }))
  const set = (uid: string, categories: unknown, extra: Record<string, unknown> = {}) =>
    update(uid, { 'config.ratingCategories': categories, ...extra })

  it('lets an admin set from one to eight', async () => {
    await assertSucceeds(set('alice', cats('Vibe')))
    await assertSucceeds(set('alice', cats(...'abcdefgh')))
    await assertSucceeds(set('alice', [{ id: crypto.randomUUID(), label: 'x'.repeat(30) }]))
  })

  it('refuses members who are not admins, and non-members', async () => {
    await assertFails(set('bob', cats('Vibe')))
    await assertFails(set('mallory', cats('Vibe')))
  })

  it('refuses none, too many, or something else entirely', async () => {
    await assertFails(set('alice', []))
    await assertFails(set('alice', cats(...'abcdefghi')))
    await assertFails(set('alice', 'Vibe'))
    await assertFails(set('alice', ['Vibe']))
  })

  it('refuses bad names, ids and extra fields, wherever they are', async () => {
    await assertFails(set('alice', cats('Vibe', '')))
    await assertFails(set('alice', cats('Vibe', ' Replay')))
    await assertFails(set('alice', cats('Vibe', 'x'.repeat(31))))
    await assertFails(set('alice', [...cats(...'abcdefg'), { id: 'last', label: 7 }]))
    await assertFails(set('alice', [{ id: 'Not An Id', label: 'Vibe' }]))
    await assertFails(set('alice', [{ id: 'vibe' }]))
    await assertFails(set('alice', [{ id: 'vibe', label: 'Vibe', weight: 2 }]))
  })

  it('refuses repeats', async () => {
    await assertFails(set('alice', cats('Vibe', 'Replay', 'vibe')))
    await assertFails(
      set('alice', [
        { id: 'a', label: 'One' },
        { id: 'a', label: 'Two' },
      ]),
    )
  })

  it('changes nothing else in the config or the group', async () => {
    await assertFails(set('alice', cats('Vibe'), { 'config.rerollsPerSeason': 50 }))
    await assertFails(set('alice', cats('Vibe'), { name: 'Ours' }))
    await assertFails(update('alice', { 'config.rerollsPerSeason': 50 }))
  })
})
