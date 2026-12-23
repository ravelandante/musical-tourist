import { describe, expect, it } from 'vitest'
import { homePhase, type PhaseInput } from './phase'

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
    expect(phase({ nextSpinnerId: 'ann' })).toEqual({ kind: 'spin', unrated: false })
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

  it('puts the spin ahead of rating when it is your turn, noting the songs still to rate', () => {
    const r = round(['ann', 'bob'], ['ann', 'bob'])
    expect(phase({ round: r, nextSpinnerId: 'ann' })).toEqual({ kind: 'spin', unrated: true })
    const rated = round(['ann', 'bob'], ['ann', 'bob'], ['ann'])
    expect(phase({ round: rated, nextSpinnerId: 'ann' })).toEqual({ kind: 'spin', unrated: false })
  })

  it('unlocks the spin at the deadline when nobody submitted', () => {
    expect(phase({ round: round([]), now: after, nextSpinnerId: 'ann' })).toEqual({
      kind: 'spin',
      unrated: false,
    })
  })

  it('still takes a late song from someone who is not spinning next', () => {
    const r = round(['bob', 'cat'], ['bob', 'cat'])
    expect(phase({ round: r, now: after, nextSpinnerId: 'cat' })).toEqual({
      kind: 'submit',
      late: true,
    })
  })
})
