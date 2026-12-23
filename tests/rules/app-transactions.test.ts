// Runs the app's own spin(), reroll(), saveSubmission(), fixLink(), flipCard(), saveRatings(), setNextSpinner(), changeDeadline(), flipAllCards(), revealRatings(), voidSpin(), setTurnOrder() and setRatingCategories() transactions against the rules, as a check that the
// two agree.
import { type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, getDocs, Timestamp, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { deadlineOptions } from '@/domain'
import {
  changeDeadline,
  flipAllCards,
  revealRatings,
  setNextSpinner,
  voidSpin,
} from '@/firebase/admin'
import { flipCard } from '@/firebase/flip'
import { saveRatings } from '@/firebase/rate'
import { reroll } from '@/firebase/reroll'
import { setRatingCategories, setTurnOrder } from '@/firebase/settings'
import { spin } from '@/firebase/spin'
import { fixLink, saveSubmission } from '@/firebase/submit'
import { dbAs, G, seed, setupEnv } from './helpers.ts'

const current = vi.hoisted(() => ({ db: null as Firestore | null }))
vi.mock('@/firebase/index', () => ({
  get db() {
    return current.db
  },
  groupId: 'test-group',
}))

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
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await db
      .doc(`groups/${G}/members/bob`)
      .set({ displayName: 'Bob', colour: '#2471a3', joinedAt: Timestamp.now() })
    await db.doc(`groups/${G}`).update({ memberIds: ['alice', 'bob'] })
  })
})

const tz = 'Africa/Johannesburg'

/** Moves a round's deadline into the past, so its cards can be flipped. */
async function passDeadline(roundId = '1') {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx
      .firestore()
      .doc(`groups/${G}/rounds/${roundId}`)
      .update({ deadline: Timestamp.fromMillis(Date.now() - 1000) })
  })
}

describe("the app's spin()", () => {
  it('passes the rules and moves the turn on', async () => {
    current.db = dbAs(env, 'alice')
    const { thisSunday, sundayAfter } = deadlineOptions(new Date(), tz)

    const first = await spin('alice', thisSunday)
    expect(first.roundId).toBe('1')

    // Nobody submitted, so round 1 only lets the next spin through once its deadline has passed.
    current.db = dbAs(env, 'bob')
    await expect(spin('bob', sundayAfter)).rejects.toThrow('No songs are in yet')
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}/rounds/1`)
        .update({ deadline: Timestamp.fromMillis(Date.now() - 60_000) })
    })
    const second = await spin('bob', sundayAfter)
    expect(second.roundId).toBe('2')
    expect(second.country).not.toBe(first.country)
    // The wheel it drew from: round 1's country is off it, and the result is a live slice.
    expect(second.slices.map((sl) => sl.code)).not.toContain(first.country)
    expect(second.slices.find((sl) => sl.code === second.country)?.greyed).toBe(false)

    const group = (await getDoc(doc(current.db, `groups/${G}`))).data()
    expect(group?.state).toEqual({
      currentRoundId: '2',
      nextSpinnerId: 'alice',
      cycle: 1,
      playedThisCycle: [first.country, second.country],
    })
  })

  it('refuses a spin out of turn', async () => {
    current.db = dbAs(env, 'bob')
    await expect(spin('bob', deadlineOptions(new Date(), tz).default)).rejects.toThrow(
      "It's not your turn",
    )
  })
})

describe("the app's reroll()", () => {
  it('passes the rules and rejects the old country', async () => {
    current.db = dbAs(env, 'alice')
    const { country: first } = await spin('alice', deadlineOptions(new Date(), tz).default)
    const { country: second } = await reroll('alice')
    const { country: third, slices } = await reroll('alice')
    expect(new Set([first, second, third]).size).toBe(3)
    // Both re-rolled countries are greyed on the wheel; the new one is live.
    const greyed = slices.filter((sl) => sl.greyed).map((sl) => sl.code)
    expect(greyed.sort()).toEqual([first, second].sort())
    expect(slices.find((sl) => sl.code === third)?.greyed).toBe(false)

    const round = (await getDoc(doc(current.db, `groups/${G}/rounds/1`))).data()
    expect(round?.country).toBe(third)
    expect(round?.rerolls).toEqual([first, second])

    const season = round?.season
    const record = (
      await getDoc(doc(current.db, `groups/${G}/seasons/${season}/memberSeason/alice`))
    ).data()
    expect(record).toEqual({ rerollsUsed: 2, rejected: [first, second] })

    const group = (await getDoc(doc(current.db, `groups/${G}`))).data()
    expect(group?.state.playedThisCycle).toEqual([third])
  })

  it('refuses anyone but the spinner', async () => {
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    current.db = dbAs(env, 'bob')
    await expect(reroll('bob')).rejects.toThrow('Only the spinner can re-roll')
  })
})

describe("the app's saveSubmission()", () => {
  const song = {
    link: 'https://youtu.be/abc',
    title: 'Pata Pata',
    artist: 'Miriam Makeba',
    notes: '',
    tags: [],
    year: null,
    foundHow: '',
  }
  const status = async () =>
    (await getDoc(doc(current.db!, `groups/${G}/rounds/1`))).data()?.submissionStatus.bob

  async function passDeadline() {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}/rounds/1`)
        .update({ deadline: Timestamp.fromMillis(Date.now() - 60_000) })
    })
  }

  beforeEach(async () => {
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    current.db = dbAs(env, 'bob')
  })

  it('submits on time, then edits without changing the status', async () => {
    expect(await saveSubmission('bob', '1', song)).toEqual({ created: true, late: false })
    const first = await status()
    expect(first.late).toBe(false)

    await passDeadline()
    expect(await saveSubmission('bob', '1', { ...song, notes: 'Sung in Xhosa' })).toEqual({
      created: false,
      late: false,
    })
    expect(await status()).toEqual(first)
  })

  it('marks the song late when it changes after the deadline', async () => {
    await saveSubmission('bob', '1', song)
    await passDeadline()
    expect(await saveSubmission('bob', '1', { ...song, title: 'Malaika' })).toEqual({
      created: false,
      late: true,
    })
    expect((await status()).late).toBe(true)
  })

  it('submits late after the deadline', async () => {
    await passDeadline()
    expect(await saveSubmission('bob', '1', song)).toEqual({ created: true, late: true })
  })

  it('refuses a round that is no longer current', async () => {
    await expect(saveSubmission('bob', '0', song)).rejects.toThrow('This round has closed')
  })
})

describe("the app's flipCard()", () => {
  const song = {
    link: 'https://youtu.be/abc',
    title: 'Pata Pata',
    artist: 'Miriam Makeba',
    notes: '',
    tags: [],
    year: null,
    foundHow: '',
  }

  beforeEach(async () => {
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    current.db = dbAs(env, 'bob')
    await saveSubmission('bob', '1', song)
    current.db = dbAs(env, 'alice')
  })

  it('refuses before the deadline', async () => {
    await expect(flipCard('alice', '1', 'bob')).rejects.toThrow('until the deadline has passed')
  })

  it("flips someone else's card, making their song readable", async () => {
    await passDeadline()
    await flipCard('alice', '1', 'bob')
    const round = (await getDoc(doc(current.db!, `groups/${G}/rounds/1`))).data()
    expect(round?.flipped).toEqual({ bob: true })
    const sub = (await getDoc(doc(current.db!, `groups/${G}/rounds/1/submissions/bob`))).data()
    expect(sub?.title).toBe('Pata Pata')
    expect(sub?.flippedAt).toBeInstanceOf(Timestamp)
  })

  it('does nothing for a card that is already flipped', async () => {
    await passDeadline()
    await flipCard('alice', '1', 'bob')
    await expect(flipCard('alice', '1', 'bob')).resolves.toBeUndefined()
  })

  it('leaves the owner able to fix the link, and nothing before the flip', async () => {
    current.db = dbAs(env, 'bob')
    await expect(fixLink('bob', '1', 'https://youtu.be/new')).rejects.toThrow("hasn't been flipped")
    await passDeadline()
    await flipCard('bob', '1', 'bob')

    const read = async () =>
      (await getDoc(doc(current.db!, `groups/${G}/rounds/1/submissions/bob`))).data()
    await fixLink('bob', '1', song.link)
    expect(await read()).toMatchObject({ link: song.link, edited: false })
    await fixLink('bob', '1', 'https://youtu.be/new')
    expect(await read()).toMatchObject({ ...song, link: 'https://youtu.be/new', edited: true })

    const round = (await getDoc(doc(current.db!, `groups/${G}/rounds/1`))).data()
    expect(round?.submissionStatus.bob.late).toBe(false)
    const log = await getDocs(collection(current.db!, `groups/${G}/rounds/1/activity`))
    expect(log.docs.filter((d) => d.data().type === 'link-fix')).toHaveLength(1)
  })

  it('refuses a round that is no longer current', async () => {
    await expect(flipCard('alice', '0', 'bob')).rejects.toThrow('This round has closed')
  })
})

describe("the app's saveRatings()", () => {
  const song = {
    link: 'https://youtu.be/abc',
    title: 'Pata Pata',
    artist: 'Miriam Makeba',
    notes: '',
    tags: [],
    year: null,
    foundHow: '',
  }
  const stars = { vibe: 4, discovery: 5, place: 3, replay: 2 }
  const round = async () => (await getDoc(doc(current.db!, `groups/${G}/rounds/1`))).data()

  beforeEach(async () => {
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    await saveSubmission('alice', '1', song)
    current.db = dbAs(env, 'bob')
    await saveSubmission('bob', '1', song)
    await passDeadline()
    await flipCard('bob', '1', 'alice')
    await flipCard('bob', '1', 'bob')
  })

  it('passes the rules, and the second rater reveals', async () => {
    current.db = dbAs(env, 'alice')
    await saveRatings('1', 'alice', { bob: stars })
    expect(await round()).toMatchObject({ ratedBy: { alice: true }, ratingsRevealed: false })

    current.db = dbAs(env, 'bob')
    await saveRatings('1', 'bob', { alice: stars })
    expect(await round()).toMatchObject({
      ratedBy: { alice: true, bob: true },
      ratingsRevealed: true,
    })
    const alices = (await getDoc(doc(current.db, `groups/${G}/rounds/1/ratings/alice`))).data()
    expect(alices?.scores).toEqual({ bob: stars })
  })

  it('lets a rating be edited', async () => {
    current.db = dbAs(env, 'alice')
    await saveRatings('1', 'alice', { bob: stars })
    await saveRatings('1', 'alice', { bob: { ...stars, vibe: 1 } })
    const mine = (await getDoc(doc(current.db, `groups/${G}/rounds/1/ratings/alice`))).data()
    expect(mine?.scores.bob.vibe).toBe(1)
  })

  it('refuses incomplete scores before writing', async () => {
    current.db = dbAs(env, 'alice')
    await expect(saveRatings('1', 'alice', { bob: { vibe: 4 } })).rejects.toThrow(
      'Give every song a score',
    )
  })
})

describe("the app's setNextSpinner()", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}`)
        .update({ adminIds: ['alice'] })
    })
  })

  it('passes the rules before the first spin, with nothing to log', async () => {
    current.db = dbAs(env, 'alice')
    await setNextSpinner('alice', 'bob')
    const group = (await getDoc(doc(current.db, `groups/${G}`))).data()
    expect(group?.state.nextSpinnerId).toBe('bob')
  })

  it('logs the change in the current round, and the new spinner can spin', async () => {
    current.db = dbAs(env, 'alice')
    const { thisSunday, sundayAfter } = deadlineOptions(new Date(), tz)
    await spin('alice', thisSunday)
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}/rounds/1`)
        .update({ deadline: Timestamp.fromMillis(Date.now() - 60_000) })
    })

    // Bob is next by the turn order; hand the turn back to Alice.
    await setNextSpinner('alice', 'alice')
    const log = await getDocs(collection(current.db, `groups/${G}/rounds/1/activity`))
    const entry = log.docs.map((d) => d.data()).find((e) => e.type === 'next-spinner')
    expect(entry).toMatchObject({ actorId: 'alice', payload: { from: 'bob', to: 'alice' } })

    const second = await spin('alice', sundayAfter)
    expect(second.roundId).toBe('2')
    const group = (await getDoc(doc(current.db, `groups/${G}`))).data()
    expect(group?.state.nextSpinnerId).toBe('bob')
  })

  it('refuses members who are not admins', async () => {
    current.db = dbAs(env, 'bob')
    await expect(setNextSpinner('bob', 'bob')).rejects.toThrow()
  })
})

describe("the app's changeDeadline()", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}`)
        .update({ adminIds: ['alice'] })
    })
  })

  it('passes the rules, re-marks songs, and logs the move', async () => {
    current.db = dbAs(env, 'alice')
    const { thisSunday } = deadlineOptions(new Date(), tz)
    await spin('alice', thisSunday)
    // Spun an hour ago, so a deadline of a minute ago is after the spin.
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}/rounds/1`)
        .update({ spunAt: Timestamp.fromMillis(Date.now() - 3_600_000) })
    })
    current.db = dbAs(env, 'bob')
    await saveSubmission('bob', '1', {
      link: 'https://example.com/song',
      title: 'Song',
      artist: 'Someone',
      notes: '',
      tags: [],
      year: null,
      foundHow: '',
    })

    // Bob was on time; a deadline of a minute ago makes him late.
    current.db = dbAs(env, 'alice')
    const earlier = new Date(Date.now() - 60_000)
    expect(await changeDeadline('alice', '1', earlier)).toEqual({ bob: true })

    const round = (await getDoc(doc(current.db, `groups/${G}/rounds/1`))).data()
    expect(round?.deadline.toMillis()).toBe(earlier.getTime())
    expect(round?.submissionStatus.bob.late).toBe(true)
    const log = await getDocs(collection(current.db, `groups/${G}/rounds/1/activity`))
    const entry = log.docs.map((d) => d.data()).find((e) => e.type === 'deadline')
    expect(entry?.payload).toEqual({ from: thisSunday.getTime(), to: earlier.getTime() })

    // And back again.
    expect(await changeDeadline('alice', '1', thisSunday)).toEqual({ bob: false })
  })

  it('refuses members who are not admins', async () => {
    current.db = dbAs(env, 'alice')
    const { thisSunday, sundayAfter } = deadlineOptions(new Date(), tz)
    await spin('alice', thisSunday)
    current.db = dbAs(env, 'bob')
    await expect(changeDeadline('bob', '1', sundayAfter)).rejects.toThrow()
  })
})

describe("the app's flipAllCards() and revealRatings()", () => {
  const song = {
    link: 'https://example.com/song',
    title: 'Song',
    artist: 'Someone',
    notes: '',
    tags: [],
    year: null,
    foundHow: '',
  }

  // Three members, all submitted, so one transaction flips three cards.
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await db
        .doc(`groups/${G}/members/cara`)
        .set({ displayName: 'Cara', colour: '#2f6b45', joinedAt: Timestamp.now() })
      await db
        .doc(`groups/${G}`)
        .update({ memberIds: ['alice', 'bob', 'cara'], adminIds: ['alice'] })
    })
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    for (const uid of ['alice', 'bob', 'cara']) {
      current.db = dbAs(env, uid)
      await saveSubmission(uid, '1', song)
    }
    current.db = dbAs(env, 'alice')
  })

  it('flips every card in one go, then reveals the ratings early, logging both', async () => {
    expect(await flipAllCards('alice', '1')).toEqual(['alice', 'bob', 'cara'])
    const round = (await getDoc(doc(current.db!, `groups/${G}/rounds/1`))).data()
    expect(round?.flipped).toEqual({ alice: true, bob: true, cara: true })
    current.db = dbAs(env, 'bob')
    const sub = (await getDoc(doc(current.db, `groups/${G}/rounds/1/submissions/cara`))).data()
    expect(sub?.flippedAt).toBeInstanceOf(Timestamp)

    current.db = dbAs(env, 'alice')
    expect(await flipAllCards('alice', '1')).toEqual([])
    await revealRatings('alice', '1')
    const after = (await getDoc(doc(current.db, `groups/${G}/rounds/1`))).data()
    expect(after?.ratingsRevealed).toBe(true)
    await expect(revealRatings('alice', '1')).resolves.toBeUndefined()

    const log = await getDocs(collection(current.db, `groups/${G}/rounds/1/activity`))
    const entries = log.docs.map((d) => d.data())
    expect(entries.find((e) => e.type === 'flip-all')?.payload).toEqual({
      ownerIds: ['alice', 'bob', 'cara'],
    })
    expect(entries.filter((e) => e.type === 'reveal-ratings')).toHaveLength(1)
  })

  it('flips only the cards still face down', async () => {
    await passDeadline()
    await flipCard('alice', '1', 'bob')
    expect(await flipAllCards('alice', '1')).toEqual(['alice', 'cara'])
  })

  it('refuses to reveal the ratings while a card is face down', async () => {
    await expect(revealRatings('alice', '1')).rejects.toThrow('Every card has to be face up')
  })

  it('refuses members who are not admins', async () => {
    current.db = dbAs(env, 'bob')
    await expect(flipAllCards('bob', '1')).rejects.toThrow()
  })
})

describe("the app's voidSpin()", () => {
  const song = {
    link: 'https://example.com/song',
    title: 'Song',
    artist: 'Someone',
    notes: '',
    tags: [],
    year: null,
    foundHow: '',
  }

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}`)
        .update({ adminIds: ['alice'] })
    })
  })

  /** Round 1 played through to the end, so Bob can spin round 2. */
  async function playRoundOne() {
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    await saveSubmission('alice', '1', song)
    await passDeadline()
    await flipCard('alice', '1', 'alice')
  }

  it('deletes the round and everything in it, and the same spinner spins again', async () => {
    await playRoundOne()
    current.db = dbAs(env, 'bob')
    const { country } = await spin('bob', deadlineOptions(new Date(), tz).default)
    await saveSubmission('bob', '2', song)
    current.db = dbAs(env, 'alice')
    await saveSubmission('alice', '2', song)
    await flipAllCards('alice', '2')
    await saveRatings('2', 'alice', { bob: { vibe: 3, discovery: 3, place: 3, replay: 3 } })

    await voidSpin('alice', '2')

    const db = current.db
    expect((await getDoc(doc(db, `groups/${G}/rounds/2`))).exists()).toBe(false)
    // Listed with the rules off: a song's read rule can't be applied to a list query.
    await env.withSecurityRulesDisabled(async (ctx) => {
      for (const sub of ['submissions', 'ratings', 'activity']) {
        const left = await ctx.firestore().collection(`groups/${G}/rounds/2/${sub}`).get()
        expect(left.size).toBe(0)
      }
    })
    const group = (await getDoc(doc(db, `groups/${G}`))).data()
    expect(group?.state.currentRoundId).toBe('1')
    expect(group?.state.nextSpinnerId).toBe('bob')
    expect(group?.state.playedThisCycle).not.toContain(country)
    const log = await getDocs(collection(db, `groups/${G}/rounds/1/activity`))
    expect(log.docs.map((d) => d.data()).find((e) => e.type === 'void')?.payload).toEqual({
      round: 2,
      country,
    })

    // Bob spins round 2 afresh.
    current.db = dbAs(env, 'bob')
    const again = await spin('bob', deadlineOptions(new Date(), tz).default)
    expect(again.roundId).toBe('2')
  })

  it('voids the very first spin, back to no round at all', async () => {
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    await voidSpin('alice', '1')
    const group = (await getDoc(doc(current.db, `groups/${G}`))).data()
    expect(group?.state).toEqual({
      currentRoundId: null,
      nextSpinnerId: 'alice',
      cycle: 1,
      playedThisCycle: [],
    })
  })

  it('refuses members who are not admins', async () => {
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    current.db = dbAs(env, 'bob')
    await expect(voidSpin('bob', '1')).rejects.toThrow()
  })
})

describe("the app's setTurnOrder()", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await db
        .doc(`groups/${G}/members/cara`)
        .set({ displayName: 'Cara', colour: '#2f6b45', joinedAt: Timestamp.now() })
      await db.doc(`groups/${G}`).update({ memberIds: ['alice', 'bob', 'cara'] })
    })
  })

  it('passes the rules, is logged, and the next spin follows the new order', async () => {
    current.db = dbAs(env, 'alice')
    const { thisSunday, sundayAfter } = deadlineOptions(new Date(), tz)
    await spin('alice', thisSunday)
    await passDeadline()

    // Bob stays next, but Alice now follows him instead of Cara.
    current.db = dbAs(env, 'cara')
    await setTurnOrder('cara', ['cara', 'bob', 'alice'])
    const log = await getDocs(collection(current.db, `groups/${G}/rounds/1/activity`))
    expect(log.docs.map((d) => d.data()).find((e) => e.type === 'turn-order')).toMatchObject({
      actorId: 'cara',
      payload: {},
    })

    current.db = dbAs(env, 'bob')
    await spin('bob', sundayAfter)
    const group = (await getDoc(doc(current.db, `groups/${G}`))).data()
    expect(group?.memberIds).toEqual(['cara', 'bob', 'alice'])
    expect(group?.state.nextSpinnerId).toBe('alice')
  })

  it('refuses an order made before someone joined', async () => {
    current.db = dbAs(env, 'bob')
    await expect(setTurnOrder('bob', ['bob', 'alice'])).rejects.toThrow('members have changed')
  })
})

describe("the app's setRatingCategories()", () => {
  const song = {
    link: 'https://example.com/song',
    title: 'Song',
    artist: 'Someone',
    notes: '',
    tags: [],
    year: null,
    foundHow: '',
  }

  /** Bob's song in round `id`, face up, for Alice to rate. */
  async function bobsSong(id: string) {
    current.db = dbAs(env, 'bob')
    await saveSubmission('bob', id, song)
    current.db = dbAs(env, 'alice')
    await flipAllCards('alice', id)
  }

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}`)
        .update({ adminIds: ['alice'] })
    })
  })

  it('leaves the current round alone, and the next one is rated in the new ones', async () => {
    current.db = dbAs(env, 'alice')
    const { thisSunday } = deadlineOptions(new Date(), tz)
    await spin('alice', thisSunday)
    await bobsSong('1')
    await setRatingCategories('alice', [
      { id: 'vibe', label: ' Mood ' },
      { id: 'lyrics', label: 'Lyrics' },
    ])
    const log = await getDocs(collection(current.db!, `groups/${G}/rounds/1/activity`))
    expect(log.docs.filter((d) => d.data().type === 'categories')).toHaveLength(1)

    await saveRatings('1', 'alice', { bob: { vibe: 4, discovery: 5, place: 3, replay: 2 } })

    await setNextSpinner('alice', 'alice')
    await spin('alice', thisSunday)
    await bobsSong('2')
    await expect(
      saveRatings('2', 'alice', { bob: { vibe: 4, discovery: 5, place: 3, replay: 2 } }),
    ).rejects.toThrow('Give every song a score')
    await saveRatings('2', 'alice', { bob: { vibe: 4, lyrics: 5 } })
    const mine = (await getDoc(doc(current.db!, `groups/${G}/rounds/2/ratings/alice`))).data()
    expect(mine?.categoriesSnapshot).toEqual([
      { id: 'vibe', label: 'Mood' },
      { id: 'lyrics', label: 'Lyrics' },
    ])
  })

  it('refuses two with the same name, and members who are not admins', async () => {
    current.db = dbAs(env, 'alice')
    await expect(
      setRatingCategories('alice', [
        { id: 'a', label: 'Vibe' },
        { id: 'b', label: 'vibe ' },
      ]),
    ).rejects.toThrow('the same name')
    current.db = dbAs(env, 'bob')
    await expect(setRatingCategories('bob', [{ id: 'a', label: 'Vibe' }])).rejects.toThrow()
  })
})

describe('the activity log', () => {
  const song = {
    link: 'https://youtu.be/abc',
    title: 'Pata Pata',
    artist: 'Miriam Makeba',
    notes: '',
    tags: [],
    year: null,
    foundHow: '',
  }

  it('gets one entry per action, with nothing hidden in it', async () => {
    current.db = dbAs(env, 'alice')
    const { country: first } = await spin('alice', deadlineOptions(new Date(), tz).default)
    const { country: second } = await reroll('alice')
    await saveSubmission('alice', '1', song)
    await saveSubmission('alice', '1', { ...song, notes: 'edited on time: not logged' })
    current.db = dbAs(env, 'bob')
    await saveSubmission('bob', '1', song)
    await passDeadline()
    await flipCard('bob', '1', 'alice')
    await flipCard('bob', '1', 'bob')
    await flipCard('bob', '1', 'bob')
    await saveRatings('1', 'bob', { alice: { vibe: 4, discovery: 5, place: 3, replay: 2 } })
    await saveRatings('1', 'bob', { alice: { vibe: 1, discovery: 5, place: 3, replay: 2 } })

    const log = (await getDocs(collection(current.db, `groups/${G}/rounds/1/activity`))).docs
      .map((d) => d.data())
      .sort((a, b) => a.at.toMillis() - b.at.toMillis())
    expect(log.map(({ type, actorId, payload }) => ({ type, actorId, payload }))).toEqual([
      { type: 'spin', actorId: 'alice', payload: { country: first } },
      { type: 'reroll', actorId: 'alice', payload: { from: first, to: second } },
      { type: 'submit', actorId: 'alice', payload: { late: false } },
      { type: 'submit', actorId: 'bob', payload: { late: false } },
      { type: 'flip', actorId: 'bob', payload: { ownerId: 'alice' } },
      { type: 'flip', actorId: 'bob', payload: { ownerId: 'bob' } },
      { type: 'rate', actorId: 'bob', payload: {} },
    ])
  })

  it('logs an edit that makes a song late', async () => {
    current.db = dbAs(env, 'alice')
    await spin('alice', deadlineOptions(new Date(), tz).default)
    await saveSubmission('alice', '1', song)
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx
        .firestore()
        .doc(`groups/${G}/rounds/1`)
        .update({ deadline: Timestamp.fromMillis(Date.now() - 60_000) })
    })
    await saveSubmission('alice', '1', { ...song, link: 'https://youtu.be/xyz' })

    const types = (await getDocs(collection(current.db, `groups/${G}/rounds/1/activity`))).docs
      .map((d) => d.data().type)
      .sort()
    expect(types).toEqual(['late-edit', 'spin', 'submit'])
  })
})
