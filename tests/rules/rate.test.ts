import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { DEFAULT_RATING_CATEGORIES } from '@/domain/rating'
import { dbAs, G, seed, setupEnv } from './helpers.ts'

let env: RulesTestEnvironment

const DAY_MS = 24 * 60 * 60 * 1000
const ROUND = `groups/${G}/rounds/1`
const rating = (uid: string) => `${ROUND}/ratings/${uid}`
const STARS = { vibe: 4, discovery: 5, place: 3, replay: 2 }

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

/** Round 1 is current; alice, bob and cara have submitted, and every card is flipped. */
async function seedRound(round: Record<string, unknown> = {}) {
  const status = { at: Timestamp.now(), late: false }
  const flipped = { ...SONG, flippedAt: Timestamp.now() }
  const member = (displayName: string) => ({
    displayName,
    colour: '#2471a3',
    joinedAt: Timestamp.now(),
  })
  await setDocs({
    [`groups/${G}/members/bob`]: member('Bob'),
    [`groups/${G}/members/cara`]: member('Cara'),
    [`groups/${G}/members/dan`]: member('Dan'),
    [ROUND]: {
      number: 1,
      season: 2027,
      spinnerId: 'alice',
      turnIndex: 0,
      spunAt: Timestamp.fromMillis(Date.now() - 3 * DAY_MS),
      deadline: Timestamp.fromMillis(Date.now() - DAY_MS),
      country: 'ZA',
      rerolls: [],
      submissionStatus: { alice: status, bob: status, cara: status },
      flipped: { alice: true, bob: true, cara: true },
      ratedBy: {},
      ratingsRevealed: false,
      ...round,
    },
    [`${ROUND}/submissions/alice`]: flipped,
    [`${ROUND}/submissions/bob`]: flipped,
    [`${ROUND}/submissions/cara`]: flipped,
  })
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx
      .firestore()
      .doc(`groups/${G}`)
      .update({
        memberIds: ['alice', 'bob', 'cara', 'dan'],
        state: { currentRoundId: '1', nextSpinnerId: 'bob', cycle: 1, playedThisCycle: ['ZA'] },
      })
  })
}

interface RateOptions {
  scores?: Record<string, unknown>
  categoriesSnapshot?: unknown
  extra?: Record<string, unknown>
  /** Round fields to write alongside (defaults to ratedBy.{rater} = true). */
  roundUpdate?: Record<string, unknown> | null
}

/** The batch the app runs to save `rater`'s ratings, with knobs for breaking it. */
function rateBatch(db: Firestore, rater: string, opts: RateOptions = {}) {
  const others = ['alice', 'bob', 'cara'].filter((u) => u !== rater)
  const batch = writeBatch(db)
  batch.set(doc(db, rating(rater)), {
    scores: opts.scores ?? Object.fromEntries(others.map((u) => [u, STARS])),
    categoriesSnapshot: opts.categoriesSnapshot ?? DEFAULT_RATING_CATEGORIES,
    ...opts.extra,
  })
  const roundUpdate =
    opts.roundUpdate === undefined ? { [`ratedBy.${rater}`]: true } : opts.roundUpdate
  if (roundUpdate) batch.update(doc(db, ROUND), roundUpdate)
  return batch.commit()
}

const as = (uid: string | null) => dbAs(env, uid)

describe('saving a rating', () => {
  it("lets a member rate everyone else's song", async () => {
    await assertSucceeds(rateBatch(as('alice'), 'alice'))
  })

  it("lets a member who didn't submit rate every song", async () => {
    await assertSucceeds(
      rateBatch(as('dan'), 'dan', {
        scores: { alice: STARS, bob: STARS, cara: STARS },
      }),
    )
  })

  it('refuses non-members', async () => {
    await assertFails(rateBatch(as('mallory'), 'mallory'))
    await assertFails(rateBatch(as(null), 'alice'))
  })

  it('refuses rating as someone else', async () => {
    await assertFails(rateBatch(as('bob'), 'alice'))
  })

  it('refuses rating before every card is flipped', async () => {
    await seedRound({ flipped: { alice: true, bob: true } })
    await assertFails(rateBatch(as('alice'), 'alice'))
  })

  it('refuses rating your own song', async () => {
    await assertFails(
      rateBatch(as('alice'), 'alice', { scores: { alice: STARS, bob: STARS, cara: STARS } }),
    )
  })

  it('refuses leaving a song out', async () => {
    await assertFails(rateBatch(as('alice'), 'alice', { scores: { bob: STARS } }))
  })

  it("refuses rating someone who didn't submit", async () => {
    await assertFails(
      rateBatch(as('alice'), 'alice', { scores: { bob: STARS, cara: STARS, dan: STARS } }),
    )
  })

  it('refuses a missing or extra category', async () => {
    const three = { vibe: 4, discovery: 5, place: 3 }
    await assertFails(rateBatch(as('alice'), 'alice', { scores: { bob: STARS, cara: three } }))
    await assertFails(rateBatch(as('alice'), 'alice', { scores: { bob: three, cara: three } }))
    await assertFails(
      rateBatch(as('alice'), 'alice', { scores: { bob: STARS, cara: { ...STARS, extra: 3 } } }),
    )
  })

  it('refuses stars that are not a whole 1 to 5', async () => {
    for (const bad of [0, 6, 2.5, '3', null]) {
      await assertFails(
        rateBatch(as('alice'), 'alice', { scores: { bob: STARS, cara: { ...STARS, vibe: bad } } }),
      )
    }
  })

  it('refuses a snapshot that is not the round’s', async () => {
    await assertFails(
      rateBatch(as('alice'), 'alice', {
        categoriesSnapshot: [{ id: 'vibe', label: 'Vibe' }],
        scores: { bob: { vibe: 3 }, cara: { vibe: 3 } },
      }),
    )
  })

  it("uses the round's own categories, whatever the config says now", async () => {
    const cats = [{ id: 'vibe', label: 'Vibe' }]
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(ROUND).update({ ratingCategories: cats })
      await ctx
        .firestore()
        .doc(`groups/${G}`)
        .update({ 'config.ratingCategories': [{ id: 'mood', label: 'Mood' }] })
    })
    await assertFails(rateBatch(as('alice'), 'alice'))
    await assertSucceeds(
      rateBatch(as('alice'), 'alice', {
        categoriesSnapshot: cats,
        scores: { bob: { vibe: 3 }, cara: { vibe: 5 } },
      }),
    )
  })

  it('uses the defaults for a round with no categories of its own', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}`)
        .update({ 'config.ratingCategories': [{ id: 'mood', label: 'Mood' }] })
    })
    await assertSucceeds(rateBatch(as('alice'), 'alice'))
  })

  it('refuses other fields', async () => {
    await assertFails(rateBatch(as('alice'), 'alice', { extra: { comment: 'Nice' } }))
  })

  it('needs ratedBy set in the same batch', async () => {
    await assertFails(rateBatch(as('alice'), 'alice', { roundUpdate: null }))
  })

  it('refuses ratedBy without a rating', async () => {
    await assertFails(updateDoc(doc(as('alice'), ROUND), { 'ratedBy.alice': true }))
  })

  it('refuses marking someone else as rated', async () => {
    await assertFails(
      rateBatch(as('alice'), 'alice', {
        roundUpdate: { 'ratedBy.alice': true, 'ratedBy.bob': true },
      }),
    )
  })

  it('refuses other round changes alongside', async () => {
    await assertFails(
      rateBatch(as('alice'), 'alice', { roundUpdate: { 'ratedBy.alice': true, country: 'NG' } }),
    )
  })

  it('lets a rating be edited, without touching the round again', async () => {
    await rateBatch(as('alice'), 'alice')
    await assertSucceeds(
      rateBatch(as('alice'), 'alice', {
        scores: { bob: { ...STARS, vibe: 1 }, cara: STARS },
        roundUpdate: null,
      }),
    )
  })

  it("refuses changing a rating's snapshot", async () => {
    await rateBatch(as('alice'), 'alice')
    const cats = [{ id: 'vibe', label: 'Vibe' }]
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`groups/${G}`).update({ 'config.ratingCategories': cats })
    })
    await assertFails(
      rateBatch(as('alice'), 'alice', {
        categoriesSnapshot: cats,
        scores: { bob: { vibe: 3 }, cara: { vibe: 5 } },
        roundUpdate: null,
      }),
    )
    // The old categories still apply to the old rating.
    await assertSucceeds(rateBatch(as('alice'), 'alice', { roundUpdate: null }))
  })

  it('lets a rating be edited after the next spin', async () => {
    await rateBatch(as('alice'), 'alice')
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`groups/${G}`).update({ 'state.currentRoundId': '2' })
    })
    await assertSucceeds(rateBatch(as('bob'), 'bob'))
    await assertSucceeds(rateBatch(as('alice'), 'alice', { roundUpdate: null }))
  })

  it('refuses deleting a rating or un-rating', async () => {
    await rateBatch(as('alice'), 'alice')
    const db = as('alice')
    await assertFails(
      writeBatch(db)
        .delete(doc(db, rating('alice')))
        .commit(),
    )
    await assertFails(updateDoc(doc(db, ROUND), { 'ratedBy.alice': deleteField() }))
  })
})

describe('revealing ratings', () => {
  const reveal = (rater: string) =>
    rateBatch(as(rater), rater, {
      roundUpdate: { [`ratedBy.${rater}`]: true, ratingsRevealed: true },
    })

  it('lets the last rater reveal them', async () => {
    await rateBatch(as('alice'), 'alice')
    await rateBatch(as('bob'), 'bob')
    await assertSucceeds(reveal('cara'))
  })

  it('refuses revealing before everyone who submitted has rated', async () => {
    await rateBatch(as('alice'), 'alice')
    await assertFails(reveal('bob'))
    await assertFails(updateDoc(doc(as('bob'), ROUND), { ratingsRevealed: true }))
  })

  it("doesn't wait for members who didn't submit", async () => {
    await rateBatch(as('alice'), 'alice')
    await rateBatch(as('bob'), 'bob')
    await rateBatch(as('cara'), 'cara')
    await assertSucceeds(updateDoc(doc(as('dan'), ROUND), { ratingsRevealed: true }))
  })

  it('refuses un-revealing', async () => {
    await rateBatch(as('alice'), 'alice')
    await rateBatch(as('bob'), 'bob')
    await reveal('cara')
    await assertFails(updateDoc(doc(as('alice'), ROUND), { ratingsRevealed: false }))
  })
})

describe('reading ratings', () => {
  beforeEach(async () => {
    await rateBatch(as('alice'), 'alice')
  })

  it('lets you read your own', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), rating('alice'))))
  })

  it("hides others' until revealed", async () => {
    await assertFails(getDoc(doc(as('bob'), rating('alice'))))
    await assertFails(getDocs(collection(as('bob'), `${ROUND}/ratings`)))
  })

  it('shows them once revealed', async () => {
    await rateBatch(as('bob'), 'bob')
    await rateBatch(as('cara'), 'cara', {
      roundUpdate: { 'ratedBy.cara': true, ratingsRevealed: true },
    })
    await assertSucceeds(getDoc(doc(as('bob'), rating('alice'))))
    await assertSucceeds(getDocs(collection(as('dan'), `${ROUND}/ratings`)))
  })

  it('shows them after the next spin, even if not everyone rated', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`groups/${G}`).update({ 'state.currentRoundId': '2' })
    })
    await assertSucceeds(getDoc(doc(as('bob'), rating('alice'))))
    await assertSucceeds(getDocs(collection(as('bob'), `${ROUND}/ratings`)))
  })

  it('hides them from non-members', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(ROUND).update({ ratingsRevealed: true })
    })
    await assertFails(getDoc(doc(as('mallory'), rating('alice'))))
  })
})
