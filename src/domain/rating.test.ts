import { describe, expect, it } from 'vitest'
import {
  categoryScore,
  DEFAULT_RATING_CATEGORIES,
  everyoneRated,
  isStar,
  ratingOpen,
  ratingsVisible,
  ratingTargets,
  scoresComplete,
  songScore,
  type Rating,
} from '@/domain/rating'

const both = { alice: {}, bob: {} }
const cats = [
  { id: 'vibe', label: 'Vibe' },
  { id: 'replay', label: 'Replay' },
]

describe('ratingOpen', () => {
  it('opens once every card is flipped', () => {
    expect(ratingOpen({ submissionStatus: both, flipped: { alice: true } })).toBe(false)
    expect(ratingOpen({ submissionStatus: both, flipped: { alice: true, bob: true } })).toBe(true)
  })

  it('stays shut with no songs', () => {
    expect(ratingOpen({ submissionStatus: {}, flipped: {} })).toBe(false)
  })
})

describe('ratingTargets', () => {
  it("is everyone else's song, in turn order", () => {
    expect(
      ratingTargets(['alice', 'bob', 'cara'], { cara: {}, alice: {}, bob: {} }, 'bob'),
    ).toEqual(['alice', 'cara'])
  })

  it('skips members without a song', () => {
    expect(ratingTargets(['alice', 'bob', 'cara'], { alice: {} }, 'bob')).toEqual(['alice'])
  })

  it('includes a submitter who has left the group, last', () => {
    expect(ratingTargets(['alice'], { zed: {}, alice: {} }, 'bob')).toEqual(['alice', 'zed'])
  })

  it('is empty for the only submitter', () => {
    expect(ratingTargets(['alice', 'bob'], { alice: {} }, 'alice')).toEqual([])
  })
})

describe('isStar', () => {
  it('accepts whole numbers from 1 to 5', () => {
    expect([1, 2, 3, 4, 5].every(isStar)).toBe(true)
    expect([0, 6, 2.5, '3', null].some(isStar)).toBe(false)
  })
})

describe('scoresComplete', () => {
  const full = { vibe: 4, replay: 2 }

  it('needs every target in every category', () => {
    expect(scoresComplete({ alice: full, cara: full }, ['alice', 'cara'], cats)).toBe(true)
    expect(scoresComplete({ alice: full }, ['alice', 'cara'], cats)).toBe(false)
    expect(scoresComplete({ alice: full, cara: { vibe: 4 } }, ['alice', 'cara'], cats)).toBe(false)
  })

  it('refuses extra songs or categories', () => {
    expect(scoresComplete({ alice: full, bob: full }, ['alice'], cats)).toBe(false)
    expect(scoresComplete({ alice: { ...full, extra: 3 } }, ['alice'], cats)).toBe(false)
  })

  it('refuses stars out of range', () => {
    expect(scoresComplete({ alice: { vibe: 0, replay: 2 } }, ['alice'], cats)).toBe(false)
    expect(scoresComplete({ alice: { vibe: 3.5, replay: 2 } }, ['alice'], cats)).toBe(false)
  })
})

describe('everyoneRated', () => {
  const round = (ratedBy: Record<string, true>) => ({
    submissionStatus: both,
    flipped: both,
    ratedBy,
    ratingsRevealed: false,
  })

  it('waits for everyone who submitted', () => {
    expect(everyoneRated(round({ alice: true }))).toBe(false)
    expect(everyoneRated(round({ alice: true, bob: true }))).toBe(true)
  })
})

describe('ratingsVisible', () => {
  const round = (ratingsRevealed: boolean) => ({
    submissionStatus: both,
    flipped: both,
    ratedBy: {},
    ratingsRevealed,
  })

  it('shows them once revealed', () => {
    expect(ratingsVisible(round(false), true)).toBe(false)
    expect(ratingsVisible(round(true), true)).toBe(true)
  })

  it('shows them once the round is over, revealed or not', () => {
    expect(ratingsVisible(round(false), false)).toBe(true)
  })
})

describe('songScore', () => {
  const rating = (scores: Rating['scores']): Rating => ({
    scores,
    categoriesSnapshot: DEFAULT_RATING_CATEGORIES,
  })

  it("averages each rater's categories, then the raters", () => {
    const ratings = [
      rating({ alice: { vibe: 5, replay: 3 } }), // 4
      rating({ alice: { vibe: 2, replay: 2 } }), // 2
    ]
    expect(songScore(ratings, 'alice')).toBe(3)
  })

  it("ignores raters who didn't rate the song", () => {
    expect(songScore([rating({ alice: { vibe: 4 } }), rating({ bob: { vibe: 1 } })], 'alice')).toBe(
      4,
    )
  })

  it('is null with no ratings', () => {
    expect(songScore([], 'alice')).toBeNull()
  })
})

describe('categoryScore', () => {
  it('averages one category across raters', () => {
    const ratings: Rating[] = [
      { scores: { alice: { vibe: 5 } }, categoriesSnapshot: cats },
      { scores: { alice: { vibe: 2 } }, categoriesSnapshot: cats },
      { scores: { bob: { vibe: 1 } }, categoriesSnapshot: cats },
    ]
    expect(categoryScore(ratings, 'alice', 'vibe')).toBe(3.5)
    expect(categoryScore(ratings, 'alice', 'replay')).toBeNull()
  })
})
