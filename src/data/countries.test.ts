import { describe, expect, it } from 'vitest'
import { CONTINENTS, countries, countriesByCode, flagEmoji } from '@/data/countries'

describe('countries dataset', () => {
  it('has the expected number of places', () => {
    // 242 Natural Earth shapes − 8 excluded − 2 merged. Update deliberately if the curation changes.
    expect(countries).toHaveLength(232)
  })

  it('has unique, well-formed ISO codes', () => {
    const codes = countries.map((c) => c.code)
    expect(new Set(codes).size).toBe(codes.length)
    for (const code of codes) expect(code).toMatch(/^[A-Z]{2}$/)
    expect(countriesByCode.size).toBe(countries.length)
  })

  it('gives every place a known continent and a sub-region', () => {
    for (const c of countries) {
      expect(CONTINENTS, c.name).toContain(c.continent)
      expect(c.subregion, c.name).not.toBe('')
      expect(c.subregion, c.name).not.toMatch(/seven seas/i)
    }
  })

  it('covers all six continents', () => {
    expect(new Set(countries.map((c) => c.continent))).toEqual(new Set(CONTINENTS))
  })

  it('has a readable name for every place', () => {
    for (const c of countries) {
      expect(c.name.trim(), c.code).toBe(c.name)
      expect(c.name, c.code).not.toMatch(/\b(Is|Rep|Ter|St|Fr|Eq|N|S|W)\.(\s|$)/)
    }
  })

  it('matches each flag to its code', () => {
    for (const c of countries) expect(c.flag, c.name).toBe(flagEmoji(c.code))
  })

  it('has label points in range', () => {
    for (const { name, label } of countries) {
      const [lon, lat] = label
      expect(lon, name).toBeGreaterThanOrEqual(-180)
      expect(lon, name).toBeLessThanOrEqual(180)
      expect(lat, name).toBeGreaterThanOrEqual(-90)
      expect(lat, name).toBeLessThanOrEqual(90)
    }
  })

  it('assigns every map shape to exactly one place', () => {
    const shapes = countries.flatMap((c) => c.shapes)
    expect(countries.every((c) => c.shapes.length > 0)).toBe(true)
    expect(new Set(shapes).size).toBe(shapes.length)
  })

  it('handles the known awkward cases', () => {
    expect(countriesByCode.get('FR')?.name).toBe('France') // ISO_A2 is -99 in Natural Earth
    expect(countriesByCode.get('NO')?.name).toBe('Norway') // likewise
    expect(countriesByCode.get('XK')?.name).toBe('Kosovo')
    expect(countriesByCode.get('SO')?.shapes).toEqual(['SOM', 'SOL'])
    expect(countriesByCode.get('CY')?.shapes).toEqual(['CYP', 'CYN'])
    expect(countriesByCode.get('MV')?.continent).toBe('Asia') // was "Seven seas"
    expect(countriesByCode.has('AQ')).toBe(false)
  })

  it('marks small places as tiny and large ones not', () => {
    expect(countriesByCode.get('VA')?.tiny).toBe(true)
    expect(countriesByCode.get('SG')?.tiny).toBe(true)
    expect(countriesByCode.get('ZA')?.tiny).toBe(false)
  })
})

describe('flagEmoji', () => {
  it('builds regional-indicator pairs', () => {
    expect(flagEmoji('ZA')).toBe('🇿🇦')
    expect(flagEmoji('gb')).toBe('🇬🇧')
  })
})
