import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  arrayUnion,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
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
  // Alice is an admin; Bob is a member who isn't.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await db.doc(`groups/${G}`).update({ memberIds: ['alice', 'bob'], adminIds: ['alice'] })
    await db.doc(`groups/${G}/members/bob`).set({ displayName: 'Bob', colour: '#2471a3' })
  })
})

describe('the admins list', () => {
  it('is readable by members, like the rest of the group', async () => {
    await assertSucceeds(getDoc(doc(dbAs(env, 'bob'), `groups/${G}`)))
  })

  it('cannot be changed by an admin', async () => {
    const db = dbAs(env, 'alice')
    await assertFails(updateDoc(doc(db, `groups/${G}`), { adminIds: ['alice', 'bob'] }))
    await assertFails(updateDoc(doc(db, `groups/${G}`), { adminIds: [] }))
    await assertFails(updateDoc(doc(db, `groups/${G}`), { adminIds: deleteField() }))
  })

  it('cannot be joined by a member', async () => {
    const db = dbAs(env, 'bob')
    await assertFails(updateDoc(doc(db, `groups/${G}`), { adminIds: arrayUnion('bob') }))
  })

  it('cannot ride along with a state change', async () => {
    const db = dbAs(env, 'alice')
    await assertFails(
      updateDoc(doc(db, `groups/${G}`), {
        'state.nextSpinnerId': 'bob',
        adminIds: arrayUnion('bob'),
      }),
    )
  })

  it('cannot be joined while redeeming an invite', async () => {
    const db = dbAs(env, 'carol')
    const batch = writeBatch(db)
    batch.update(doc(db, `groups/${G}/invites/fresh`), {
      usedBy: 'carol',
      usedAt: serverTimestamp(),
    })
    batch.update(doc(db, `groups/${G}`), {
      memberIds: arrayUnion('carol'),
      adminIds: arrayUnion('carol'),
    })
    batch.set(doc(db, `groups/${G}/members/carol`), {
      displayName: 'Carol',
      colour: '#2471a3',
      joinedAt: serverTimestamp(),
      joinedVia: 'fresh',
    })
    await assertFails(batch.commit())
  })

  it('does not let an admin delete the group', async () => {
    await assertFails(deleteDoc(doc(dbAs(env, 'alice'), `groups/${G}`)))
  })
})
