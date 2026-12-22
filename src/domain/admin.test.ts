import { describe, expect, it } from 'vitest'
import {
  canRevealRatings,
  deadlineProblem,
  faceDownCards,
  restatus,
  voidedState,
  voidProblem,
} from './admin'

const t = (iso: string) => new Date(iso)
const DEADLINE = t('2027-01-10T14:00:00Z')

describe('restatus', () => {
  const statuses = {
    early: { at: t('2027-01-08T10:00:00Z'), late: false },
    onTheDot: { at: DEADLINE, late: false },
    late: { at: t('2027-01-11T09:00:00Z'), late: true },
  }

  it('changes nothing when the deadline stays put', () => {
    expect(restatus(statuses, DEADLINE)).toEqual({})
  })

  it('makes a song late when the deadline moves before it', () => {
    expect(restatus(statuses, t('2027-01-09T14:00:00Z'))).toEqual({ onTheDot: true })
    expect(restatus(statuses, t('2027-01-07T14:00:00Z'))).toEqual({ early: true, onTheDot: true })
  })

  it('makes a late song on time when the deadline moves past it', () => {
    expect(restatus(statuses, t('2027-01-11T09:00:00Z'))).toEqual({ late: false })
  })

  it('counts a song in at the deadline itself as on time, like the rules', () => {
    expect(restatus({ x: { at: DEADLINE, late: true } }, DEADLINE)).toEqual({ x: false })
  })
})

describe('deadlineProblem', () => {
  const spunAt = t('2027-01-03T16:00:00Z')
  const now = t('2027-01-05T10:00:00Z')

  it('accepts any time from the spin to four weeks from now', () => {
    expect(deadlineProblem(spunAt, spunAt, now)).toBeNull()
    expect(deadlineProblem(now, spunAt, now)).toBeNull()
    expect(deadlineProblem(t('2027-02-02T10:00:00Z'), spunAt, now)).toBeNull()
  })

  it('refuses a time before the spin', () => {
    expect(deadlineProblem(t('2027-01-03T15:59:00Z'), spunAt, now)).toBe('before-spin')
  })

  it('refuses a time more than four weeks away', () => {
    expect(deadlineProblem(t('2027-02-02T10:01:00Z'), spunAt, now)).toBe('too-far')
  })

  it('refuses a date that is not a date', () => {
    expect(deadlineProblem(new Date(NaN), spunAt, now)).toBe('invalid')
  })
})

describe('faceDownCards', () => {
  const members = ['alex', 'sam', 'kim']

  it('lists the submitted cards not yet flipped, in turn order', () => {
    const round = {
      submissionStatus: { kim: {}, alex: {}, sam: {} },
      flipped: { sam: true },
    }
    expect(faceDownCards(round, members)).toEqual(['alex', 'kim'])
  })

  it('is empty when every card is up, or nobody submitted', () => {
    expect(
      faceDownCards({ submissionStatus: { sam: {} }, flipped: { sam: true } }, members),
    ).toEqual([])
    expect(faceDownCards({ submissionStatus: {}, flipped: {} }, members)).toEqual([])
  })

  it('puts a former member last', () => {
    const round = { submissionStatus: { gone: {}, sam: {} }, flipped: {} }
    expect(faceDownCards(round, members)).toEqual(['sam', 'gone'])
  })
})

describe('canRevealRatings', () => {
  const open = {
    submissionStatus: { alex: {}, sam: {} },
    flipped: { alex: true, sam: true },
    ratedBy: { alex: true },
    ratingsRevealed: false,
  }

  it('allows it once every card is up and the ratings are hidden', () => {
    expect(canRevealRatings(open)).toBe(true)
  })

  it('refuses while a card is face down', () => {
    expect(canRevealRatings({ ...open, flipped: { alex: true } })).toBe(false)
  })

  it('refuses a round with no songs', () => {
    expect(canRevealRatings({ ...open, submissionStatus: {}, flipped: {} })).toBe(false)
  })

  it('refuses ratings already revealed', () => {
    expect(canRevealRatings({ ...open, ratingsRevealed: true })).toBe(false)
  })
})

describe('voidProblem', () => {
  const state = { currentRoundId: '5', nextSpinnerId: 'sam', cycle: 1, playedThisCycle: ['PE'] }

  it('allows voiding a round mid-cycle, or the very first spin', () => {
    expect(voidProblem({ ...state, playedThisCycle: ['PE', 'MN'] })).toBeNull()
    expect(voidProblem({ ...state, currentRoundId: '1' })).toBeNull()
  })

  it('refuses when there is no round', () => {
    expect(voidProblem({ ...state, currentRoundId: null, playedThisCycle: [] })).toBe('no-round')
  })

  it('refuses the first spin of a new cycle', () => {
    expect(voidProblem({ ...state, cycle: 2 })).toBe('new-cycle')
    expect(voidProblem({ ...state, cycle: 2, playedThisCycle: ['PE', 'MN'] })).toBeNull()
  })
})

describe('voidedState', () => {
  it('makes the round before current, hands the spin back, and returns the country', () => {
    const state = {
      currentRoundId: '5',
      nextSpinnerId: 'sam',
      cycle: 1,
      playedThisCycle: ['FR', 'PE', 'MN'],
    }
    expect(voidedState(state, { spinnerId: 'alex', country: 'PE' })).toEqual({
      currentRoundId: '4',
      nextSpinnerId: 'alex',
      cycle: 1,
      playedThisCycle: ['FR', 'MN'],
    })
  })

  it('goes back to no round at all from round 1', () => {
    const state = { currentRoundId: '1', nextSpinnerId: 'sam', cycle: 1, playedThisCycle: ['PE'] }
    expect(voidedState(state, { spinnerId: 'alex', country: 'PE' })).toEqual({
      currentRoundId: null,
      nextSpinnerId: 'alex',
      cycle: 1,
      playedThisCycle: [],
    })
  })
})
