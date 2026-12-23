import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { dbAs, G, seed, setupEnv } from './helpers.ts'

let env: RulesTestEnvironment

const DAY_MS = 24 * 60 * 60 * 1000
const ROUND = `groups/${G}/rounds/1`
const sub = (uid: string, round = '1') => `groups/${G}/rounds/${round}/submissions/${uid}`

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

beforeAll(async () => {
  env = await setupEnv()
})
afterAll(async () => {
  await env.cleanup()
})
beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  await seedRound()
})

async function setDocs(docs: Record<string, Record<string, unknown>>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const [path, data] of Object.entries(docs)) await ctx.firestore().doc(path).set(data)
  })
}

/** Round 1 is current; alice and bob have both submitted; nothing is flipped yet. */
async function seedRound(round: Record<string, unknown> = {}) {
  const status = { at: Timestamp.now(), late: false }
  await setDocs({
    [`groups/${G}/members/bob`]: {
      displayName: 'Bob',
      colour: '#2471a3',
      joinedAt: Timestamp.now(),
    },
    [ROUND]: {
      number: 1,
      season: 2027,
      spinnerId: 'alice',
      turnIndex: 0,
      spunAt: Timestamp.fromMillis(Date.now() - 3 * DAY_MS),
      deadline: Timestamp.fromMillis(Date.now() - DAY_MS),
      country: 'ZA',
      rerolls: [],
      submissionStatus: { alice: status, bob: status },
      flipped: {},
      ratedBy: {},
      ratingsRevealed: false,
      ...round,
    },
    [sub('alice')]: SONG,
    [sub('bob')]: SONG,
  })
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx
      .firestore()
      .doc(`groups/${G}`)
      .update({
        memberIds: ['alice', 'bob'],
        state: { currentRoundId: '1', nextSpinnerId: 'bob', cycle: 1, playedThisCycle: ['ZA'] },
      })
  })
}

interface FlipOptions {
  round?: string
  flippedAt?: unknown
  /** Who the round's `flipped` entry names (defaults to the card's owner). */
  entryFor?: string
  entryValue?: unknown
  skip?: 'submission' | 'round'
}

/** The batch the app runs to flip `owner`'s card, with knobs for breaking it. */
function flipBatch(db: Firestore, owner: string, opts: FlipOptions = {}) {
  const round = opts.round ?? '1'
  const batch = writeBatch(db)
  if (opts.skip !== 'submission') {
    batch.update(doc(db, sub(owner, round)), { flippedAt: opts.flippedAt ?? serverTimestamp() })
  }
  if (opts.skip !== 'round') {
    batch.update(doc(db, `groups/${G}/rounds/${round}`), {
      [`flipped.${opts.entryFor ?? owner}`]: opts.entryValue ?? true,
    })
  }
  return batch.commit()
}

const alice = () => dbAs(env, 'alice')
const bob = () => dbAs(env, 'bob')

describe('flipping a card', () => {
  it("lets a member flip someone else's card", async () => {
    await assertSucceeds(flipBatch(alice(), 'bob'))
  })

  it('lets a member flip their own card', async () => {
    await assertSucceeds(flipBatch(bob(), 'bob'))
  })

  it('refuses a flip before the deadline, even of your own card', async () => {
    await seedRound({ deadline: Timestamp.fromMillis(Date.now() + DAY_MS) })
    await assertFails(flipBatch(alice(), 'bob'))
    await assertFails(flipBatch(bob(), 'bob'))
  })

  it('makes the song readable by the other members', async () => {
    await assertFails(getDoc(doc(alice(), sub('bob'))))
    await flipBatch(alice(), 'bob')
    await assertSucceeds(getDoc(doc(alice(), sub('bob'))))
  })

  it('refuses non-members', async () => {
    await assertFails(flipBatch(dbAs(env, 'mallory'), 'bob'))
    await assertFails(flipBatch(dbAs(env, null), 'bob'))
  })

  it('needs both halves of the batch', async () => {
    await assertFails(flipBatch(alice(), 'bob', { skip: 'round' }))
    await assertFails(flipBatch(alice(), 'bob', { skip: 'submission' }))
  })

  it('refuses a flip time from the client', async () => {
    await assertFails(
      flipBatch(alice(), 'bob', { flippedAt: Timestamp.fromMillis(Date.now() - DAY_MS) }),
    )
  })

  it("refuses a round entry that doesn't match the flipped card", async () => {
    await assertFails(flipBatch(alice(), 'bob', { entryFor: 'alice' }))
    await assertFails(flipBatch(alice(), 'bob', { entryValue: false }))
  })

  it('refuses flipping two cards with one submission write', async () => {
    const db = alice()
    const batch = writeBatch(db)
    batch.update(doc(db, sub('bob')), { flippedAt: serverTimestamp() })
    batch.update(doc(db, ROUND), { 'flipped.bob': true, 'flipped.alice': true })
    await assertFails(batch.commit())
  })

  it('refuses flipping two cards in one batch', async () => {
    const db = alice()
    const batch = writeBatch(db)
    batch.update(doc(db, sub('bob')), { flippedAt: serverTimestamp() })
    batch.update(doc(db, sub('alice')), { flippedAt: serverTimestamp() })
    batch.update(doc(db, ROUND), { 'flipped.bob': true, 'flipped.alice': true })
    await assertFails(batch.commit())
  })

  it('refuses flipping a card twice', async () => {
    await assertSucceeds(flipBatch(alice(), 'bob'))
    await assertFails(flipBatch(alice(), 'bob'))
    await assertFails(updateDoc(doc(alice(), sub('bob')), { flippedAt: serverTimestamp() }))
  })

  it('refuses turning a card face down again', async () => {
    await flipBatch(alice(), 'bob')
    await assertFails(updateDoc(doc(bob(), sub('bob')), { flippedAt: deleteField() }))
    await assertFails(updateDoc(doc(bob(), ROUND), { 'flipped.bob': deleteField() }))
  })

  it("refuses flipping a member who hasn't submitted", async () => {
    await seedRound({ submissionStatus: { alice: { at: Timestamp.now(), late: false } } })
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(sub('bob')).delete()
    })
    await assertFails(flipBatch(alice(), 'bob'))
    await assertFails(flipBatch(alice(), 'bob', { skip: 'submission' }))
  })

  it('refuses flips other than flippedAt in the submission write', async () => {
    const db = alice()
    const batch = writeBatch(db)
    batch.update(doc(db, sub('bob')), { flippedAt: serverTimestamp(), title: 'Mine now' })
    batch.update(doc(db, ROUND), { 'flipped.bob': true })
    await assertFails(batch.commit())
  })

  it('refuses other round changes alongside the flip', async () => {
    const db = alice()
    const batch = writeBatch(db)
    batch.update(doc(db, sub('bob')), { flippedAt: serverTimestamp() })
    batch.update(doc(db, ROUND), { 'flipped.bob': true, country: 'NG' })
    await assertFails(batch.commit())
  })

  it('refuses flips in a round that is no longer current', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`groups/${G}`).update({ 'state.currentRoundId': '2' })
    })
    await assertFails(flipBatch(alice(), 'bob'))
  })

  it('stops the owner editing once flipped', async () => {
    await flipBatch(alice(), 'bob')
    await assertFails(updateDoc(doc(bob(), sub('bob')), { notes: 'One more thing' }))
  })
})

describe("fixing a flipped song's link", () => {
  const LINK = 'https://youtu.be/xyz'
  const fix = { link: LINK, edited: true }

  beforeEach(async () => {
    await flipBatch(alice(), 'bob')
  })

  it('lets the owner replace the link, more than once', async () => {
    await assertSucceeds(updateDoc(doc(bob(), sub('bob')), fix))
    await assertSucceeds(updateDoc(doc(bob(), sub('bob')), { link: 'https://youtu.be/again' }))
  })

  it('works in a past round too', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`groups/${G}`).update({ 'state.currentRoundId': '2' })
    })
    await assertSucceeds(updateDoc(doc(bob(), sub('bob')), fix))
  })

  it("refuses anyone else, and a card that isn't flipped", async () => {
    await assertFails(updateDoc(doc(alice(), sub('bob')), fix))
    await assertFails(updateDoc(doc(dbAs(env, 'mallory'), sub('bob')), fix))
    await assertFails(updateDoc(doc(alice(), sub('alice')), fix))
  })

  it('refuses changing anything else with it', async () => {
    for (const extra of [
      { title: 'Malaika' },
      { artist: 'Someone' },
      { notes: 'One more thing' },
      { flippedAt: serverTimestamp() },
    ]) {
      await assertFails(updateDoc(doc(bob(), sub('bob')), { ...fix, ...extra }))
    }
  })

  it('needs the edited marker, which then stays', async () => {
    await assertFails(updateDoc(doc(bob(), sub('bob')), { link: LINK }))
    await assertFails(updateDoc(doc(bob(), sub('bob')), { edited: true }))
    await updateDoc(doc(bob(), sub('bob')), fix)
    await assertFails(updateDoc(doc(bob(), sub('bob')), { edited: false }))
    await assertFails(updateDoc(doc(bob(), sub('bob')), { link: SONG.link, edited: false }))
  })

  it('refuses a bad link', async () => {
    for (const link of [
      '',
      'http://youtu.be/xyz',
      'https://a b',
      `https://${'a'.repeat(500)}`,
      7,
    ]) {
      await assertFails(updateDoc(doc(bob(), sub('bob')), { ...fix, link }))
    }
  })

  it('refuses changing the on time or late status with it', async () => {
    const db = bob()
    const batch = writeBatch(db)
    batch.update(doc(db, sub('bob')), fix)
    batch.update(doc(db, ROUND), { 'submissionStatus.bob': { at: serverTimestamp(), late: true } })
    await assertFails(batch.commit())
  })
})
