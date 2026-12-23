import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { dbAs, G, seed, setupEnv } from './helpers.ts'

let env: RulesTestEnvironment

const LOG = `groups/${G}/rounds/1/activity`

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
    await db.doc(`${LOG}/existing`).set({
      type: 'spin',
      actorId: 'alice',
      at: Timestamp.now(),
      payload: { country: 'ZA' },
    })
  })
})

const entry = (type: string, payload: Record<string, unknown>, actorId = 'alice') => ({
  type,
  actorId,
  at: serverTimestamp(),
  payload,
})

const add = (uid: string, data: Record<string, unknown>, log = LOG) =>
  addDoc(collection(dbAs(env, uid), log), data)

describe('reading the activity log', () => {
  it('lets members read it', async () => {
    await assertSucceeds(getDocs(collection(dbAs(env, 'alice'), LOG)))
  })

  it('hides it from non-members and signed-out visitors', async () => {
    await assertFails(getDocs(collection(dbAs(env, 'mallory'), LOG)))
    await assertFails(getDocs(collection(dbAs(env, null), LOG)))
  })
})

describe('writing an entry', () => {
  it('accepts every well-formed type', async () => {
    await assertSucceeds(add('alice', entry('spin', { country: 'PE' })))
    await assertSucceeds(add('alice', entry('reroll', { from: 'PE', to: 'MN' })))
    await assertSucceeds(add('alice', entry('submit', { late: true })))
    await assertSucceeds(add('alice', entry('late-edit', {})))
    await assertSucceeds(add('alice', entry('link-fix', {})))
    await assertSucceeds(add('alice', entry('flip', { ownerId: 'bob' })))
    await assertSucceeds(add('alice', entry('rate', {})))
    await assertSucceeds(add('alice', entry('turn-order', {})))
  })

  it('refuses non-members', async () => {
    await assertFails(add('mallory', entry('rate', {}, 'mallory')))
  })

  it('refuses an entry in someone else’s name', async () => {
    await assertFails(add('alice', entry('rate', {}, 'bob')))
  })

  it('refuses a client-chosen time', async () => {
    await assertFails(add('alice', { ...entry('rate', {}), at: Timestamp.now() }))
  })

  it('refuses unknown types and extra fields', async () => {
    await assertFails(add('alice', entry('missed', {})))
    await assertFails(add('alice', { ...entry('rate', {}), note: 'hi' }))
    await assertFails(add('alice', { type: 'rate', actorId: 'alice', at: serverTimestamp() }))
  })

  it('refuses payloads that could leak a song or a score', async () => {
    await assertFails(add('alice', entry('submit', { late: false, title: 'Pata Pata' })))
    await assertFails(add('alice', entry('rate', { scores: { bob: { vibe: 5 } } })))
    await assertFails(add('alice', entry('flip', { ownerId: 'bob', link: 'x' })))
  })

  it('refuses malformed payloads', async () => {
    await assertFails(add('alice', entry('spin', { country: 'XX' })))
    await assertFails(add('alice', entry('spin', {})))
    await assertFails(add('alice', entry('reroll', { from: 'PE' })))
    await assertFails(add('alice', entry('submit', { late: 'yes' })))
    await assertFails(add('alice', entry('flip', { ownerId: 7 })))
  })

  it('refuses entries for a round that does not exist', async () => {
    await assertFails(add('alice', entry('rate', {}), `groups/${G}/rounds/9/activity`))
  })

  it('keeps entries append-only', async () => {
    const existing = doc(dbAs(env, 'alice'), `${LOG}/existing`)
    await assertFails(updateDoc(existing, { type: 'rate', payload: {} }))
    await assertFails(setDoc(existing, entry('spin', { country: 'PE' })))
    await assertFails(deleteDoc(existing))
  })
})
