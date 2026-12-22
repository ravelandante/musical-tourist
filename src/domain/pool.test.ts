import { describe, expect, it } from 'vitest'
import { drawPool, pickCountry } from '@/domain/pool'

const ALL = ['AA', 'BB', 'CC', 'DD']

describe('drawPool', () => {
  it('is everything at the start of a cycle', () => {
    expect(drawPool(ALL, [], [])).toEqual({ pool: ALL, refilled: false })
  })

  it('removes countries played this cycle', () => {
    expect(drawPool(ALL, ['BB', 'DD'], [])).toEqual({ pool: ['AA', 'CC'], refilled: false })
  })

  it("removes the spinner's rejected countries", () => {
    expect(drawPool(ALL, ['AA'], ['CC'])).toEqual({ pool: ['BB', 'DD'], refilled: false })
  })

  it('ignores rejections when only rejected countries are left unplayed', () => {
    expect(drawPool(ALL, ['AA', 'BB'], ['CC', 'DD'])).toEqual({
      pool: ['CC', 'DD'],
      refilled: false,
    })
  })

  it('refills once every country has been played', () => {
    expect(drawPool(ALL, ALL, [])).toEqual({ pool: ALL, refilled: true })
  })

  it("keeps the spinner's rejections out of a refilled pool", () => {
    expect(drawPool(ALL, ALL, ['AA'])).toEqual({ pool: ['BB', 'CC', 'DD'], refilled: true })
  })

  it('falls back to everything if a refill would otherwise be empty', () => {
    expect(drawPool(ALL, ALL, ALL)).toEqual({ pool: ALL, refilled: true })
  })

  it('ignores played or rejected codes that are not in the dataset', () => {
    expect(drawPool(ALL, ['ZZ'], ['YY'])).toEqual({ pool: ALL, refilled: false })
  })
})

describe('pickCountry', () => {
  it('maps the random number onto the pool', () => {
    expect(pickCountry(ALL, () => 0)).toBe('AA')
    expect(pickCountry(ALL, () => 0.5)).toBe('CC')
    expect(pickCountry(ALL, () => 0.9999)).toBe('DD')
  })

  it('stays in range even if random returns 1', () => {
    expect(pickCountry(ALL, () => 1)).toBe('DD')
  })

  it('throws on an empty pool', () => {
    expect(() => pickCountry([])).toThrow()
  })
})
