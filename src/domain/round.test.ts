import { describe, expect, it } from 'vitest'
import {
  allCardsFlipped,
  nextRoundId,
  previousRoundId,
  spinLock,
  spinUnlocked,
} from '@/domain/round'

describe('nextRoundId', () => {
  it('starts at 1', () => {
    expect(nextRoundId(null)).toBe('1')
  })

  it('counts up numerically', () => {
    expect(nextRoundId('1')).toBe('2')
    expect(nextRoundId('9')).toBe('10')
    expect(nextRoundId('99')).toBe('100')
  })
})

describe('previousRoundId', () => {
  it('is null before round 2', () => {
    expect(previousRoundId(null)).toBeNull()
    expect(previousRoundId('1')).toBeNull()
  })

  it('counts down numerically', () => {
    expect(previousRoundId('2')).toBe('1')
    expect(previousRoundId('10')).toBe('9')
  })
})

describe('allCardsFlipped', () => {
  it('is true when every submitted card is flipped', () => {
    expect(
      allCardsFlipped({ submissionStatus: { a: {}, b: {} }, flipped: { a: true, b: true } }),
    ).toBe(true)
  })

  it('is false while a card is face down', () => {
    expect(allCardsFlipped({ submissionStatus: { a: {}, b: {} }, flipped: { a: true } })).toBe(
      false,
    )
  })

  it('is true when nobody submitted', () => {
    expect(allCardsFlipped({ submissionStatus: {}, flipped: {} })).toBe(true)
  })
})

describe('spinUnlocked and spinLock', () => {
  const deadline = new Date('2027-01-10T14:00:00Z')
  const before = new Date('2027-01-09T10:00:00Z')
  const after = new Date('2027-01-10T14:00:01Z')
  const songs = { submissionStatus: { a: {}, b: {} }, deadline }

  it('unlocks once every card is flipped, even before the deadline', () => {
    const round = { ...songs, flipped: { a: true, b: true } }
    expect(spinUnlocked(round, before)).toBe(true)
    expect(spinLock(round, before)).toBeNull()
  })

  it('stays locked while a card is face down, even after the deadline', () => {
    const round = { ...songs, flipped: { a: true } }
    expect(spinUnlocked(round, after)).toBe(false)
    expect(spinLock(round, after)).toBe('face-down')
  })

  it('stays locked with no songs before the deadline', () => {
    const round = { submissionStatus: {}, flipped: {}, deadline }
    expect(spinUnlocked(round, before)).toBe(false)
    expect(spinUnlocked(round, deadline)).toBe(false)
    expect(spinLock(round, before)).toBe('no-songs')
  })

  it('unlocks with no songs once the deadline has passed', () => {
    const round = { submissionStatus: {}, flipped: {}, deadline }
    expect(spinUnlocked(round, after)).toBe(true)
    expect(spinLock(round, after)).toBeNull()
  })
})
