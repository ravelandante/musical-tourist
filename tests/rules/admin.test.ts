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

describe('changing the deadline', () => {
  const DAY = 24 * 60 * 60 * 1000
  const ROUND = `groups/${G}/rounds/1`
  const update = (uid: string, data: Record<string, unknown>) =>
    updateDoc(doc(dbAs(env, uid), ROUND), data)
  const inDays = (days: number) => Timestamp.fromMillis(Date.now() + days * DAY)

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(ROUND)
        .update({
          spunAt: Timestamp.fromMillis(Date.now() - 2 * DAY),
          deadline: inDays(3),
          submissionStatus: { bob: { at: Timestamp.now(), late: false } },
        })
    })
  })

  it('lets an admin move it later, earlier, or to now', async () => {
    await assertSucceeds(update('alice', { deadline: inDays(10) }))
    await assertSucceeds(update('alice', { deadline: inDays(1) }))
    await assertSucceeds(update('alice', { deadline: Timestamp.now() }))
  })

  it('lets songs already in be re-marked in the same write', async () => {
    await assertSucceeds(
      update('alice', { deadline: inDays(-1), 'submissionStatus.bob.late': true }),
    )
  })

  it('refuses members who are not admins', async () => {
    await assertFails(update('bob', { deadline: inDays(10) }))
  })

  it('refuses a time before the spin, or more than four weeks away', async () => {
    await assertFails(update('alice', { deadline: inDays(-3) }))
    await assertFails(update('alice', { deadline: inDays(29) }))
    await assertFails(update('alice', { deadline: 'Sunday' }))
  })

  it('only touches the deadline and the statuses', async () => {
    await assertFails(update('alice', { deadline: inDays(10), country: 'FR' }))
    await assertFails(update('alice', { deadline: inDays(10), 'flipped.bob': true }))
    await assertFails(update('alice', { deadline: inDays(10), ratingsRevealed: true }))
  })

  it('cannot add or remove a song', async () => {
    await assertFails(
      update('alice', {
        deadline: inDays(10),
        'submissionStatus.cara': { at: Timestamp.now(), late: false },
      }),
    )
    await assertFails(update('alice', { deadline: inDays(10), submissionStatus: {} }))
  })

  it('only works in the current round', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`groups/${G}`).update({ 'state.currentRoundId': '2' })
    })
    await assertFails(update('alice', { deadline: inDays(10) }))
  })
})

describe('the deadline log entry', () => {
  const add = (uid: string, payload: Record<string, unknown>) =>
    addDoc(collection(dbAs(env, uid), `groups/${G}/rounds/1/activity`), {
      type: 'deadline',
      actorId: uid,
      at: serverTimestamp(),
      payload,
    })

  it('can be written by an admin, with both times in milliseconds', async () => {
    await assertSucceeds(add('alice', { from: 1_800_000_000_000, to: 1_800_100_000_000 }))
  })

  it('cannot be written by other members', async () => {
    await assertFails(add('bob', { from: 1_800_000_000_000, to: 1_800_100_000_000 }))
  })

  it('must have both times as numbers', async () => {
    await assertFails(add('alice', { to: 1_800_100_000_000 }))
    await assertFails(add('alice', { from: 1_800_000_000_000, to: 'later' }))
  })
})

describe('flipping every card', () => {
  const ROUND = `groups/${G}/rounds/1`
  const SONG = {
    link: 'https://open.spotify.com/track/abc123',
    title: 'Pata Pata',
    artist: 'Miriam Makeba',
    notes: '',
    tags: [],
    year: null,
    foundHow: '',
    edited: false,
  }
  const status = () => ({ at: Timestamp.now(), late: false })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await db.doc(ROUND).update({
        submissionStatus: { alice: status(), bob: status(), cara: status() },
        flipped: { bob: true },
      })
      for (const uid of ['alice', 'bob', 'cara']) {
        await db.doc(`${ROUND}/submissions/${uid}`).set(SONG)
      }
      await db.doc(`${ROUND}/submissions/bob`).update({ flippedAt: Timestamp.now() })
    })
  })

  /** The app's write: every face-down card's flippedAt, and the round's flipped map. */
  const flipAll = (uid: string, owners: string[], round: Record<string, unknown>) => {
    const db = dbAs(env, uid)
    const batch = writeBatch(db)
    for (const owner of owners) {
      batch.update(doc(db, `${ROUND}/submissions/${owner}`), { flippedAt: serverTimestamp() })
    }
    batch.update(doc(db, ROUND), round)
    return batch.commit()
  }

  it('lets an admin flip the rest in one go, making the songs readable', async () => {
    await assertSucceeds(
      flipAll('alice', ['alice', 'cara'], { 'flipped.alice': true, 'flipped.cara': true }),
    )
    await assertSucceeds(getDoc(doc(dbAs(env, 'bob'), `${ROUND}/submissions/cara`)))
  })

  it('refuses members who are not admins', async () => {
    await assertFails(
      flipAll('bob', ['alice', 'cara'], { 'flipped.alice': true, 'flipped.cara': true }),
    )
  })

  it('must flip every face-down card, not some of them', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(ROUND).update({ flipped: {} })
      await ctx.firestore().doc(`${ROUND}/submissions/bob`).update({ flippedAt: deleteField() })
    })
    await assertFails(
      flipAll('alice', ['alice', 'cara'], { 'flipped.alice': true, 'flipped.cara': true }),
    )
    // One at a time is still the ordinary flip, open to anyone.
    await assertSucceeds(flipAll('bob', ['cara'], { 'flipped.cara': true }))
  })

  it('cannot flip a card for someone who did not submit', async () => {
    await assertFails(
      flipAll('alice', ['alice', 'cara'], {
        'flipped.alice': true,
        'flipped.cara': true,
        'flipped.dan': true,
      }),
    )
  })

  it('cannot turn a card face down, or set anything but true', async () => {
    await assertFails(
      flipAll('alice', ['alice', 'cara'], {
        'flipped.alice': true,
        'flipped.cara': true,
        'flipped.bob': false,
      }),
    )
    await assertFails(
      flipAll('alice', ['alice', 'cara'], { 'flipped.alice': true, 'flipped.cara': 'yes' }),
    )
  })

  it('only touches the flipped cards', async () => {
    await assertFails(
      flipAll('alice', ['alice', 'cara'], {
        'flipped.alice': true,
        'flipped.cara': true,
        ratingsRevealed: true,
      }),
    )
  })

  it('only works in the current round', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`groups/${G}`).update({ 'state.currentRoundId': '2' })
    })
    await assertFails(
      flipAll('alice', ['alice', 'cara'], { 'flipped.alice': true, 'flipped.cara': true }),
    )
  })
})

describe('revealing the ratings early', () => {
  const ROUND = `groups/${G}/rounds/1`
  const reveal = (uid: string, data: Record<string, unknown> = { ratingsRevealed: true }) =>
    updateDoc(doc(dbAs(env, uid), ROUND), data)

  beforeEach(async () => {
    const status = { at: Timestamp.now(), late: false }
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(ROUND)
        .update({
          submissionStatus: { alice: status, bob: status },
          flipped: { alice: true, bob: true },
          ratedBy: { alice: true },
        })
    })
  })

  it('lets an admin reveal them before everyone has rated', async () => {
    await assertSucceeds(reveal('alice'))
  })

  it('refuses members who are not admins', async () => {
    await assertFails(reveal('bob'))
  })

  it('needs every card face up', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(ROUND)
        .update({ flipped: { alice: true } })
    })
    await assertFails(reveal('alice'))
  })

  it('needs at least one song', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(ROUND).update({ submissionStatus: {}, flipped: {} })
    })
    await assertFails(reveal('alice'))
  })

  it('cannot hide them again', async () => {
    await reveal('alice')
    await assertFails(reveal('alice', { ratingsRevealed: false }))
  })

  it('only touches the reveal', async () => {
    await assertFails(reveal('alice', { ratingsRevealed: true, 'ratedBy.bob': true }))
  })

  it('only works in the current round', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`groups/${G}`).update({ 'state.currentRoundId': '2' })
    })
    await assertFails(reveal('alice'))
  })
})

describe('the flip-all and reveal-ratings log entries', () => {
  const add = (uid: string, type: string, payload: Record<string, unknown>) =>
    addDoc(collection(dbAs(env, uid), `groups/${G}/rounds/1/activity`), {
      type,
      actorId: uid,
      at: serverTimestamp(),
      payload,
    })

  it('can be written by an admin', async () => {
    await assertSucceeds(add('alice', 'flip-all', { ownerIds: ['bob', 'cara'] }))
    await assertSucceeds(add('alice', 'reveal-ratings', {}))
  })

  it('cannot be written by other members', async () => {
    await assertFails(add('bob', 'flip-all', { ownerIds: ['cara'] }))
    await assertFails(add('bob', 'reveal-ratings', {}))
  })

  it('must have the right payload', async () => {
    await assertFails(add('alice', 'flip-all', { ownerIds: [] }))
    await assertFails(add('alice', 'flip-all', { ownerIds: 'bob' }))
    await assertFails(add('alice', 'flip-all', {}))
    await assertFails(add('alice', 'reveal-ratings', { why: 'Bob is away' }))
  })
})

describe('voiding the current spin', () => {
  const R2 = `groups/${G}/rounds/2`
  const state = (over: Record<string, unknown> = {}) => ({
    currentRoundId: '1',
    nextSpinnerId: 'bob',
    cycle: 1,
    playedThisCycle: ['ZA'],
    ...over,
  })

  // Round 2 (Peru, spun by Bob) is current, with Cara's song, Alice's rating and a log entry.
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await db.doc(`groups/${G}`).update({
        state: {
          currentRoundId: '2',
          nextSpinnerId: 'cara',
          cycle: 1,
          playedThisCycle: ['ZA', 'PE'],
        },
      })
      await db.doc(R2).set({
        number: 2,
        season: 2027,
        spinnerId: 'bob',
        turnIndex: 1,
        spunAt: Timestamp.now(),
        deadline: Timestamp.now(),
        country: 'PE',
        rerolls: [],
        submissionStatus: { cara: { at: Timestamp.now(), late: false } },
        flipped: {},
        ratedBy: { alice: true },
        ratingsRevealed: false,
      })
      await db.doc(`${R2}/submissions/cara`).set({ link: 'https://x.test/a' })
      await db.doc(`${R2}/ratings/alice`).set({ scores: {} })
      await db.doc(`${R2}/activity/a1`).set({ type: 'spin' })
    })
  })

  /** The app's write: everything in round 2 deleted, and the group rolled back. */
  const voidAs = (
    uid: string,
    newState = state(),
    extra: (b: ReturnType<typeof writeBatch>, db: ReturnType<typeof dbAs>) => void = () => {},
  ) => {
    const db = dbAs(env, uid)
    const batch = writeBatch(db)
    batch.delete(doc(db, `${R2}/submissions/cara`))
    batch.delete(doc(db, `${R2}/ratings/alice`))
    batch.delete(doc(db, `${R2}/activity/a1`))
    batch.delete(doc(db, R2))
    batch.update(doc(db, `groups/${G}`), { state: newState })
    extra(batch, db)
    return batch.commit()
  }

  it('lets an admin delete the round and roll the group back', async () => {
    await assertSucceeds(voidAs('alice'))
  })

  it('lets the void be logged in the round before', async () => {
    await assertSucceeds(
      voidAs('alice', state(), (batch, db) =>
        batch.set(doc(collection(db, `groups/${G}/rounds/1/activity`)), {
          type: 'void',
          actorId: 'alice',
          at: serverTimestamp(),
          payload: { round: 2, country: 'PE' },
        }),
      ),
    )
  })

  it('refuses members who are not admins', async () => {
    await assertFails(voidAs('bob'))
  })

  it('must hand the spin back to the same spinner', async () => {
    await assertFails(voidAs('alice', state({ nextSpinnerId: 'cara' })))
    await assertFails(voidAs('alice', state({ nextSpinnerId: 'alice' })))
  })

  it('must put the country back in the pool, and nothing else', async () => {
    await assertFails(voidAs('alice', state({ playedThisCycle: ['ZA', 'PE'] })))
    await assertFails(voidAs('alice', state({ playedThisCycle: [] })))
  })

  it('must go back exactly one round, in the same cycle', async () => {
    await assertFails(voidAs('alice', state({ currentRoundId: null })))
    await assertFails(voidAs('alice', state({ currentRoundId: '0' })))
    await assertFails(voidAs('alice', state({ cycle: 2 })))
  })

  it('cannot roll the group back without deleting the round', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'alice'), `groups/${G}`), { state: state() }))
  })

  it('cannot delete the round without rolling the group back', async () => {
    await assertFails(deleteDoc(doc(dbAs(env, 'alice'), R2)))
  })

  it('cannot delete a song, rating or log entry on its own', async () => {
    const db = dbAs(env, 'alice')
    await assertFails(deleteDoc(doc(db, `${R2}/submissions/cara`)))
    await assertFails(deleteDoc(doc(db, `${R2}/ratings/alice`)))
    await assertFails(deleteDoc(doc(db, `${R2}/activity/a1`)))
  })

  it('cannot delete an older round', async () => {
    const db = dbAs(env, 'alice')
    const batch = writeBatch(db)
    batch.delete(doc(db, `groups/${G}/rounds/1`))
    batch.update(doc(db, `groups/${G}`), { state: state({ currentRoundId: null }) })
    await assertFails(batch.commit())
  })

  it('can void the very first spin, back to no round at all', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}`)
        .update({
          state: { currentRoundId: '1', nextSpinnerId: 'bob', cycle: 1, playedThisCycle: ['ZA'] },
        })
    })
    const db = dbAs(env, 'alice')
    const batch = writeBatch(db)
    batch.delete(doc(db, `groups/${G}/rounds/1`))
    batch.update(doc(db, `groups/${G}`), {
      state: { currentRoundId: null, nextSpinnerId: 'alice', cycle: 1, playedThisCycle: [] },
    })
    await assertSucceeds(batch.commit())
  })

  it('refuses the first spin of a new cycle', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}`)
        .update({
          state: { currentRoundId: '2', nextSpinnerId: 'cara', cycle: 2, playedThisCycle: ['PE'] },
        })
    })
    await assertFails(voidAs('alice', state({ cycle: 2, playedThisCycle: [] })))
  })
})

describe('the void log entry', () => {
  const add = (uid: string, payload: Record<string, unknown>) =>
    addDoc(collection(dbAs(env, uid), `groups/${G}/rounds/1/activity`), {
      type: 'void',
      actorId: uid,
      at: serverTimestamp(),
      payload,
    })

  it('can be written by an admin', async () => {
    await assertSucceeds(add('alice', { round: 2, country: 'PE' }))
  })

  it('cannot be written by other members', async () => {
    await assertFails(add('bob', { round: 2, country: 'PE' }))
  })

  it('must name the round and a real country', async () => {
    await assertFails(add('alice', { round: '2', country: 'PE' }))
    await assertFails(add('alice', { round: 2, country: 'XX' }))
    await assertFails(add('alice', { round: 2 }))
  })
})
