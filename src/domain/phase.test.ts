import { describe, expect, it } from 'vitest'
import { canSpin, homePhase, songsToRate, stillToRate, type PhaseInput } from './phase'

const deadline = new Date('2027-01-10T14:00:00Z')
const before = new Date('2027-01-08T10:00:00Z')
const after = new Date('2027-01-11T10:00:00Z')
const memberIds = ['ann', 'bob', 'cat']

function round(
  submitted: string[],
  flipped: string[] = [],
  ratedBy: string[] = [],
): NonNullable<PhaseInput['round']> {
  const set = (uids: string[]) => Object.fromEntries(uids.map((u) => [u, true]))
  return {
    deadline,
    submissionStatus: Object.fromEntries(submitted.map((u) => [u, { late: false }])),
    flipped: set(flipped),
    ratedBy: set(ratedBy),
    ratingsRevealed: false,
  }
}

const phase = (over: Partial<PhaseInput>) =>
  homePhase({ round: null, me: 'ann', nextSpinnerId: 'bob', memberIds, now: before, ...over })

describe('homePhase', () => {
  it('before the first spin: spin if it is your turn, otherwise wait', () => {
    expect(phase({ nextSpinnerId: 'ann' })).toEqual({ kind: 'spin' })
    expect(phase({})).toEqual({ kind: 'wait-spin', spinner: 'bob' })
  })

  it('asks for your song until it is in, and says when it will be late', () => {
    expect(phase({ round: round([]) })).toEqual({ kind: 'submit', late: false })
    expect(phase({ round: round(['bob']), now: after })).toEqual({ kind: 'submit', late: true })
  })

  it('checks you in while others are still to submit before the deadline', () => {
    expect(phase({ round: round(['ann']) })).toEqual({
      kind: 'checked-in',
      pending: ['bob', 'cat'],
    })
  })

  it('keeps you checked in until the deadline, even once everyone is in', () => {
    const r = round(['ann', 'bob', 'cat'])
    expect(phase({ round: r })).toEqual({ kind: 'checked-in', pending: [] })
    expect(phase({ round: r, now: deadline })).toEqual({ kind: 'checked-in', pending: [] })
  })

  it('moves to presenting once the deadline has passed', () => {
    expect(phase({ round: round(['ann', 'bob', 'cat'], ['bob']), now: after })).toEqual({
      kind: 'present',
      faceDown: 2,
    })
    expect(phase({ round: round(['ann', 'bob']), now: after })).toEqual({
      kind: 'present',
      faceDown: 2,
    })
  })

  it('asks you to rate once every card is flipped', () => {
    const r = round(['ann', 'bob', 'cat'], ['ann', 'bob', 'cat'])
    expect(phase({ round: r, nextSpinnerId: 'cat' })).toEqual({ kind: 'rate', count: 2 })
  })

  it('waits for the next spinner once you have rated, or have nothing to rate', () => {
    const rated = round(['ann', 'bob'], ['ann', 'bob'], ['ann'])
    expect(phase({ round: rated })).toEqual({ kind: 'wait-spin', spinner: 'bob' })
    const alone = round(['ann'], ['ann'])
    expect(phase({ round: alone })).toEqual({ kind: 'wait-spin', spinner: 'bob' })
  })

  it('asks the next spinner to rate first, then to spin', () => {
    const r = round(['ann', 'bob'], ['ann', 'bob'])
    expect(phase({ round: r, nextSpinnerId: 'ann' })).toEqual({ kind: 'rate', count: 1 })
    const rated = round(['ann', 'bob'], ['ann', 'bob'], ['ann'])
    expect(phase({ round: rated, nextSpinnerId: 'ann' })).toEqual({ kind: 'spin' })
  })

  it('still takes a late song, from the next spinner too', () => {
    const r = round(['bob', 'cat'], ['bob', 'cat'])
    for (const nextSpinnerId of ['ann', 'cat']) {
      expect(phase({ round: r, now: after, nextSpinnerId })).toEqual({ kind: 'submit', late: true })
    }
  })
})

describe('canSpin', () => {
  const can = (over: Partial<PhaseInput>) =>
    canSpin({ round: null, me: 'ann', nextSpinnerId: 'ann', now: after, ...over })

  it('needs it to be your turn', () => {
    expect(can({})).toBe(true)
    expect(can({ nextSpinnerId: 'bob' })).toBe(false)
  })

  it('waits for every card to be flipped, but not for your song or your ratings', () => {
    expect(can({ round: round(['ann', 'bob'], ['ann']) })).toBe(false)
    expect(can({ round: round(['ann', 'bob'], ['ann', 'bob']) })).toBe(true)
    expect(can({ round: round(['bob'], ['bob']) })).toBe(true)
  })

  it('unlocks at the deadline when nobody submitted', () => {
    expect(can({ round: round([]), now: before })).toBe(false)
    expect(can({ round: round([]) })).toBe(true)
  })
})

describe('stillToRate', () => {
  it('lists you first, then the others who sent a song and have not rated', () => {
    expect(stillToRate(round(['ann', 'bob', 'cat'], [], ['ann']), memberIds, 'cat')).toEqual([
      'cat',
      'bob',
    ])
  })

  it('counts you even without a song, but nobody else who sat it out', () => {
    expect(stillToRate(round(['bob'], [], []), memberIds, 'ann')).toEqual(['ann'])
  })

  it('is empty once everyone has rated, or when there is nothing to rate', () => {
    expect(stillToRate(round(['ann', 'bob'], [], ['ann', 'bob']), memberIds, 'ann')).toEqual([])
    expect(stillToRate(round(['ann']), ['ann'], 'ann')).toEqual([])
    expect(stillToRate(round([]), memberIds, 'ann')).toEqual([])
  })
})

describe('songsToRate', () => {
  it("counts the others' songs until you have rated", () => {
    expect(songsToRate(round(['ann', 'bob', 'cat']), memberIds, 'ann')).toBe(2)
    expect(songsToRate(round(['ann', 'bob', 'cat'], [], ['ann']), memberIds, 'ann')).toBe(0)
  })
})
