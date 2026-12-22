// The archive's reads: the rounds list, and a past round's songs and ratings.
import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, getDocs, orderBy, query, Timestamp } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { dbAs, G, seed, setupEnv } from './helpers.ts'

let env: RulesTestEnvironment

const DAY_MS = 24 * 60 * 60 * 1000
const round = (n: number, extra: Record<string, unknown> = {}) => ({
  number: n,
  season: 2027,
  spinnerId: 'alice',
  turnIndex: 0,
  spunAt: Timestamp.fromMillis(Date.now() - (10 - n) * DAY_MS),
  deadline: Timestamp.fromMillis(Date.now() - (8 - n) * DAY_MS),
  country: 'ZA',
  rerolls: [],
  submissionStatus: {},
  flipped: {},
  ratedBy: {},
  ratingsRevealed: false,
  ...extra,
})

const SONG = {
  link: 'https://youtu.be/abc',
  title: 'Pata Pata',
  artist: 'Miriam Makeba',
  notes: '',
  tags: [],
  year: null,
  foundHow: '',
  edited: false,
}
const CATEGORIES = [{ id: 'vibe', label: 'Vibe' }]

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
    const status = { at: Timestamp.now(), late: false }
    await db.doc(`groups/${G}`).update({ memberIds: ['alice', 'bob'], 'state.currentRoundId': '2' })
    // Round 1 is closed; bob never rated, so its ratings were never revealed.
    await db.doc(`groups/${G}/rounds/1`).set(
      round(1, {
        submissionStatus: { alice: status, bob: status },
        flipped: { alice: true, bob: true },
        ratedBy: { alice: true },
      }),
    )
    await db
      .doc(`groups/${G}/rounds/1/submissions/bob`)
      .set({ ...SONG, flippedAt: Timestamp.now() })
    await db
      .doc(`groups/${G}/rounds/1/ratings/alice`)
      .set({ scores: { bob: { vibe: 4 } }, categoriesSnapshot: CATEGORIES })
    await db.doc(`groups/${G}/rounds/2`).set(round(2))
  })
})

const rounds = (uid: string | null) =>
  query(collection(dbAs(env, uid), `groups/${G}/rounds`), orderBy('number', 'desc'))

describe('the archive', () => {
  it('lets a member list the rounds', async () => {
    await assertSucceeds(getDocs(rounds('alice')))
  })

  it('refuses the list to non-members and signed-out visitors', async () => {
    await assertFails(getDocs(rounds('mallory')))
    await assertFails(getDocs(rounds(null)))
  })

  it("lets a member read a past round's songs and every rating, revealed or not", async () => {
    const db = dbAs(env, 'bob')
    await assertSucceeds(getDoc(doc(db, `groups/${G}/rounds/1/submissions/bob`)))
    await assertSucceeds(getDoc(doc(db, `groups/${G}/rounds/1/ratings/alice`)))
    await assertSucceeds(getDocs(collection(db, `groups/${G}/rounds/1/ratings`)))
  })

  it("refuses a past round's songs and ratings to non-members", async () => {
    const db = dbAs(env, 'mallory')
    await assertFails(getDoc(doc(db, `groups/${G}/rounds/1/submissions/bob`)))
    await assertFails(getDocs(collection(db, `groups/${G}/rounds/1/ratings`)))
  })
})

describe('the map', () => {
  it("reads past rounds' ratings, but not the current round's before they're revealed", async () => {
    const db = dbAs(env, 'alice')
    await assertSucceeds(getDocs(collection(db, `groups/${G}/rounds/1/ratings`)))
    await assertFails(getDocs(collection(db, `groups/${G}/rounds/2/ratings`)))
  })
})
