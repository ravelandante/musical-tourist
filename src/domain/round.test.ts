import { describe, expect, it } from 'vitest'
import { isRoundDone, nextRoundId } from '@/domain/round'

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

describe('isRoundDone', () => {
  it('is done when every submitted card is flipped', () => {
    expect(isRoundDone({ submissionStatus: { a: {}, b: {} }, flipped: { a: true, b: true } })).toBe(
      true,
    )
  })

  it('is not done while a card is face down', () => {
    expect(isRoundDone({ submissionStatus: { a: {}, b: {} }, flipped: { a: true } })).toBe(false)
  })

  it('is done when nobody submitted', () => {
    expect(isRoundDone({ submissionStatus: {}, flipped: {} })).toBe(true)
  })
})
