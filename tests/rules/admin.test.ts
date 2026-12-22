import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  Timestamp,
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
    await db.doc(`groups/${G}`).update({
      memberIds: ['alice', 'bob', 'cara'],
      adminIds: ['alice'],
      'state.currentRoundId': '1',
    })
    await db.doc(`groups/${G}/members/bob`).set({ displayName: 'Bob', colour: '#2471a3' })
    await db.doc(`groups/${G}/members/cara`).set({ displayName: 'Cara', colour: '#2f6b45' })
    await db.doc(`groups/${G}/rounds/1`).set({
      number: 1,
      season: 2027,
      spinnerId: 'alice',
      turnIndex: 0,
      spunAt: Timestamp.now(),
      deadline: Timestamp.now(),
      country: 'ZA',
      rerolls: [],
      submissionStatus: {},
      flipped: {},
      ratedBy: {},
      ratingsRevealed: false,
    })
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

describe('setting the next spinner', () => {
  const setNext = (uid: string, data: Record<string, unknown>) =>
    updateDoc(doc(dbAs(env, uid), `groups/${G}`), data)

  it('lets an admin pick any member', async () => {
    await assertSucceeds(setNext('alice', { 'state.nextSpinnerId': 'cara' }))
    await assertSucceeds(setNext('alice', { 'state.nextSpinnerId': 'alice' }))
  })

  it('refuses members who are not admins', async () => {
    await assertFails(setNext('bob', { 'state.nextSpinnerId': 'bob' }))
  })

  it('refuses someone outside the group', async () => {
    await assertFails(setNext('alice', { 'state.nextSpinnerId': 'mallory' }))
  })

  it('changes nothing else in the state', async () => {
    await assertFails(
      setNext('alice', { 'state.nextSpinnerId': 'cara', 'state.currentRoundId': '2' }),
    )
    await assertFails(setNext('alice', { 'state.nextSpinnerId': 'cara', 'state.cycle': 2 }))
    await assertFails(
      setNext('alice', { 'state.nextSpinnerId': 'cara', 'state.playedThisCycle': ['FR'] }),
    )
  })

  it('changes nothing else in the group', async () => {
    await assertFails(setNext('alice', { 'state.nextSpinnerId': 'cara', memberIds: ['cara'] }))
    await assertFails(setNext('alice', { 'state.nextSpinnerId': 'cara', name: 'Mine' }))
  })
})

describe('the next-spinner log entry', () => {
  const LOG = `groups/${G}/rounds/1/activity`
  const entry = (actorId: string, payload: Record<string, unknown>) => ({
    type: 'next-spinner',
    actorId,
    at: serverTimestamp(),
    payload,
  })
  const add = (uid: string, data: Record<string, unknown>) =>
    addDoc(collection(dbAs(env, uid), LOG), data)

  it('can be written by an admin', async () => {
    await assertSucceeds(add('alice', entry('alice', { from: 'bob', to: 'cara' })))
  })

  it('cannot be written by other members', async () => {
    await assertFails(add('bob', entry('bob', { from: 'alice', to: 'bob' })))
  })

  it('must say who it was and who it is', async () => {
    await assertFails(add('alice', entry('alice', { to: 'cara' })))
    await assertFails(add('alice', entry('alice', { from: 'bob', to: 7 })))
    await assertFails(add('alice', entry('alice', { from: 'bob', to: 'cara', why: 'away' })))
  })
})
