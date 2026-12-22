import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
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
  tags: ['mbaqanga'],
  year: 1967,
  foundHow: '',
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

/** Round 1 (ZA) is current, spun by alice; bob has joined. `deadlineInDays` < 0 means it passed. */
async function seedRound(deadlineInDays = 7, round: Record<string, unknown> = {}) {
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
      spunAt: Timestamp.fromMillis(Date.now() - 10 * DAY_MS),
      deadline: Timestamp.fromMillis(Date.now() + deadlineInDays * DAY_MS),
      country: 'ZA',
      rerolls: [],
      submissionStatus: {},
      flipped: {},
      ratedBy: {},
      ratingsRevealed: false,
      ...round,
    },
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

/** Bob already submitted SONG on time. */
async function seedBobsSubmission(extra: Record<string, unknown> = {}) {
  await setDocs({ [sub('bob')]: { ...SONG, edited: false, ...extra } })
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx
      .firestore()
      .doc(ROUND)
      .update({ 'submissionStatus.bob': { at: Timestamp.now(), late: false } })
  })
}

interface SubmitOptions {
  uid?: string
  round?: string
  song?: Record<string, unknown>
  late?: boolean
  at?: unknown
  statusFor?: string
  skip?: 'submission' | 'status'
}

/** The batch the app runs for a first submission, as bob, with knobs for breaking it. */
function submitBatch(db: Firestore, opts: SubmitOptions = {}) {
  const uid = opts.uid ?? 'bob'
  const round = opts.round ?? '1'
  const batch = writeBatch(db)
  if (opts.skip !== 'submission') {
    batch.set(doc(db, sub(uid, round)), { ...SONG, edited: false, ...opts.song })
  }
  if (opts.skip !== 'status') {
    batch.update(doc(db, `groups/${G}/rounds/${round}`), {
      [`submissionStatus.${opts.statusFor ?? uid}`]: {
        at: opts.at ?? serverTimestamp(),
        late: opts.late ?? false,
      },
    })
  }
  return batch.commit()
}

/** An edit to bob's submission, optionally re-marking him late in the same batch. */
function editBatch(db: Firestore, changes: Record<string, unknown>, markLate = false) {
  const batch = writeBatch(db)
  batch.update(doc(db, sub('bob')), changes)
  if (markLate) {
    batch.update(doc(db, ROUND), {
      'submissionStatus.bob': { at: serverTimestamp(), late: true },
    })
  }
  return batch.commit()
}

const alice = () => dbAs(env, 'alice')
const bob = () => dbAs(env, 'bob')

describe('reading submissions', () => {
  it('lets the owner read their own unflipped song', async () => {
    await seedBobsSubmission()
    await assertSucceeds(getDoc(doc(bob(), sub('bob'))))
  })

  it('hides an unflipped song from other members', async () => {
    await seedBobsSubmission()
    await assertFails(getDoc(doc(alice(), sub('bob'))))
  })

  it('shows a flipped song to every member', async () => {
    await seedBobsSubmission({ flippedAt: Timestamp.now() })
    await assertSucceeds(getDoc(doc(alice(), sub('bob'))))
  })

  it('hides even a flipped song from non-members', async () => {
    await seedBobsSubmission({ flippedAt: Timestamp.now() })
    await assertFails(getDoc(doc(dbAs(env, 'mallory'), sub('bob'))))
    await assertFails(getDoc(doc(dbAs(env, null), sub('bob'))))
  })
})

describe('submitting', () => {
  it('accepts an on-time submission', async () => {
    await assertSucceeds(submitBatch(bob()))
  })

  it('accepts a late submission marked late', async () => {
    await seedRound(-1)
    await assertSucceeds(submitBatch(bob(), { late: true }))
  })

  it('lets the spinner submit too', async () => {
    await assertSucceeds(submitBatch(alice(), { uid: 'alice' }))
  })

  it('accepts a song with only the required fields filled in', async () => {
    await assertSucceeds(
      submitBatch(bob(), { song: { notes: '', tags: [], year: null, foundHow: '' } }),
    )
  })

  it('refuses to call a submission after the deadline on time', async () => {
    await seedRound(-1)
    await assertFails(submitBatch(bob(), { late: false }))
  })

  it('refuses to call a submission before the deadline late', async () => {
    await assertFails(submitBatch(bob(), { late: true }))
  })

  it('refuses a submission time from the client', async () => {
    await assertFails(submitBatch(bob(), { at: Timestamp.fromMillis(Date.now() - DAY_MS) }))
  })

  it('needs both halves of the batch', async () => {
    await assertFails(submitBatch(bob(), { skip: 'status' }))
    await assertFails(submitBatch(bob(), { skip: 'submission' }))
  })

  it("refuses a submission in someone else's name", async () => {
    await assertFails(submitBatch(alice(), { uid: 'bob' }))
    await assertFails(submitBatch(bob(), { statusFor: 'alice' }))
  })

  it('refuses a second first submission over an existing one', async () => {
    await seedBobsSubmission()
    await assertFails(submitBatch(bob()))
  })

  it('refuses non-members', async () => {
    await assertFails(submitBatch(dbAs(env, 'mallory'), { uid: 'mallory' }))
  })

  it('refuses submissions to a round that is no longer current', async () => {
    await setDocs({
      [`groups/${G}/rounds/2`]: { number: 2, deadline: Timestamp.fromMillis(Date.now() + DAY_MS) },
    })
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`groups/${G}`).update({ 'state.currentRoundId': '2' })
    })
    await assertFails(submitBatch(bob()))
  })

  it('refuses a submission already marked edited or flipped', async () => {
    await assertFails(submitBatch(bob(), { song: { edited: true } }))
    await assertFails(submitBatch(bob(), { song: { flippedAt: serverTimestamp() } }))
  })

  it('refuses extra or missing fields', async () => {
    await assertFails(submitBatch(bob(), { song: { rating: 5 } }))
    const withoutNotes: Partial<typeof SONG> = { ...SONG }
    delete withoutNotes.notes
    const db = bob()
    const batch = writeBatch(db)
    batch.set(doc(db, sub('bob')), { ...withoutNotes, edited: false })
    batch.update(doc(db, ROUND), {
      'submissionStatus.bob': { at: serverTimestamp(), late: false },
    })
    await assertFails(batch.commit())
  })

  it.each([
    ['a non-https link', { link: 'http://example.com/song' }],
    ['a link with a space', { link: 'https://example.com/a song' }],
    ['an over-long link', { link: `https://example.com/${'a'.repeat(500)}` }],
    ['a blank title', { title: '   ' }],
    ['an over-long artist', { artist: 'a'.repeat(201) }],
    ['over-long notes', { notes: 'a'.repeat(2001) }],
    ['11 tags', { tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }],
    ['a duplicate tag', { tags: ['jazz', 'jazz'] }],
    ['an empty tag', { tags: ['jazz', ''] }],
    ['an over-long 10th tag', { tags: [...'abcdefghi', 'x'.repeat(41)] }],
    ['a tag that is not a string', { tags: [1967] }],
    ['a year as a string', { year: '1967' }],
    ['a year far in the future', { year: 3000 }],
    ['an over-long "how I found it"', { foundHow: 'a'.repeat(501) }],
  ])('refuses %s', async (_, song) => {
    await assertFails(submitBatch(bob(), { song }))
  })
})

describe('editing a submission', () => {
  beforeEach(async () => {
    await seedBobsSubmission()
  })

  it('allows any edit before the deadline, without touching the status', async () => {
    await assertSucceeds(editBatch(bob(), { link: 'https://youtu.be/xyz', notes: 'Sung in Xhosa' }))
  })

  it('refuses to re-mark the status before the deadline', async () => {
    await assertFails(editBatch(bob(), { title: 'Other song' }, true))
  })

  it('keeps the status for edits that leave the song alone after the deadline', async () => {
    await seedRound(-1, { submissionStatus: { bob: { at: Timestamp.now(), late: false } } })
    await assertSucceeds(editBatch(bob(), { notes: 'Recorded in 1967', tags: [], year: null }))
  })

  it('refuses to re-mark the status when the song is left alone', async () => {
    await seedRound(-1, { submissionStatus: { bob: { at: Timestamp.now(), late: false } } })
    await assertFails(editBatch(bob(), { notes: 'Recorded in 1967' }, true))
  })

  it.each(['link', 'title', 'artist'])(
    'marks the song late when its %s changes after the deadline',
    async (field) => {
      await seedRound(-1, { submissionStatus: { bob: { at: Timestamp.now(), late: false } } })
      const change = { [field]: field === 'link' ? 'https://youtu.be/xyz' : 'Something else' }
      await assertFails(editBatch(bob(), change))
      await assertSucceeds(editBatch(bob(), change, true))
    },
  )

  it('refuses an edit once the card is flipped', async () => {
    await setDocs({ [sub('bob')]: { ...SONG, edited: false, flippedAt: Timestamp.now() } })
    await assertFails(editBatch(bob(), { notes: 'Too late' }))
  })

  it('refuses an edit after the next spin', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`groups/${G}`).update({ 'state.currentRoundId': '2' })
    })
    await assertFails(editBatch(bob(), { notes: 'Too late' }))
  })

  it('refuses edits to the edited marker or flip time', async () => {
    await assertFails(editBatch(bob(), { edited: true }))
    await assertFails(editBatch(bob(), { flippedAt: serverTimestamp() }))
  })

  it('refuses an invalid edit', async () => {
    await assertFails(editBatch(bob(), { title: '' }))
  })

  it("refuses edits to someone else's song", async () => {
    await assertFails(updateDoc(doc(alice(), sub('bob')), { notes: 'Hi' }))
    await assertFails(setDoc(doc(alice(), sub('bob')), { ...SONG, edited: false }))
  })
})
