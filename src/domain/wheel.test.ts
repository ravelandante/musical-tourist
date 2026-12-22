import { describe, expect, it } from 'vitest'
import type { Continent, Country } from '@/data/country'
import { countries } from '@/data/countries'
import { easeOut, landingRotation, sliceAtRotation, SPIN_TURNS, wheelSlices } from './wheel'

const place = (code: string, name: string, continent: Continent): Country => ({
  code,
  name,
  continent,
  flag: '',
  subregion: '',
  label: [0, 0],
  tiny: false,
  shapes: [],
})

const ALL = [
  place('FR', 'France', 'Europe'),
  place('ZA', 'South Africa', 'Africa'),
  place('PE', 'Peru', 'South America'),
  place('KE', 'Kenya', 'Africa'),
  place('JP', 'Japan', 'Asia'),
]

const codes = (slices: { code: string }[]) => slices.map((s) => s.code)

describe('wheelSlices', () => {
  it('groups by continent, then by name', () => {
    expect(codes(wheelSlices(ALL, [], []))).toEqual(['KE', 'ZA', 'JP', 'FR', 'PE'])
  })

  it('leaves played countries off the wheel entirely', () => {
    expect(codes(wheelSlices(ALL, ['ZA', 'JP'], []))).toEqual(['KE', 'FR', 'PE'])
  })

  it('greys the spinner’s re-rolled countries that are still unplayed', () => {
    const slices = wheelSlices(ALL, ['ZA'], ['KE', 'ZA'])
    expect(slices.filter((s) => s.greyed).map((s) => s.code)).toEqual(['KE'])
    expect(codes(slices)).not.toContain('ZA')
  })

  it('makes re-rolled countries live when nothing else is left', () => {
    const slices = wheelSlices(ALL, ['ZA', 'JP', 'FR'], ['KE', 'PE'])
    expect(slices).toEqual([
      { code: 'KE', continent: 'Africa', greyed: false },
      { code: 'PE', continent: 'South America', greyed: false },
    ])
  })

  it('shows the whole world again after a refill, still greying rejections', () => {
    const slices = wheelSlices(ALL, codes(ALL), ['JP'])
    expect(slices).toHaveLength(5)
    expect(slices.filter((s) => s.greyed).map((s) => s.code)).toEqual(['JP'])
  })

  it('covers the real dataset', () => {
    expect(wheelSlices(countries, [], [])).toHaveLength(countries.length)
  })
})

describe('landing and reading the pointer', () => {
  it('always lands strictly inside the target slice', () => {
    for (const count of [1, 2, 5, 232]) {
      for (const index of [0, Math.floor(count / 2), count - 1]) {
        for (const r of [0, 0.5, 0.999999]) {
          const end = landingRotation(0, index, count, () => r)
          expect(sliceAtRotation(end, count)).toBe(index)
        }
      }
    }
  })

  it('turns forward at least the full turns from wherever it starts', () => {
    for (const from of [0, 123.4, 4000]) {
      const end = landingRotation(from, 3, 10, () => 0.5)
      expect(end - from).toBeGreaterThan((SPIN_TURNS - 1) * 360)
      expect(end - from).toBeLessThanOrEqual((SPIN_TURNS + 1) * 360)
      expect(sliceAtRotation(end, 10)).toBe(3)
    }
  })

  it('reads slice 0 at rest, then later slices as the wheel turns clockwise', () => {
    expect(sliceAtRotation(0, 4)).toBe(0)
    expect(sliceAtRotation(-1, 4)).toBe(0)
    expect(sliceAtRotation(1, 4)).toBe(3)
    expect(sliceAtRotation(91, 4)).toBe(2)
  })
})

describe('easeOut', () => {
  it('runs from 0 to 1, clamped', () => {
    expect(easeOut(0)).toBe(0)
    expect(easeOut(1)).toBe(1)
    expect(easeOut(2)).toBe(1)
    expect(easeOut(0.5)).toBeGreaterThan(0.5)
  })
})
