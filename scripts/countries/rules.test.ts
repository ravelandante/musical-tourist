import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import countries from '../../src/data/countries.json' with { type: 'json' }
import { BEGIN, codesInRules, countriesBlock, END } from './rules.ts'

describe('the country list in firestore.rules', () => {
  it('matches countries.json (run `npm run build:countries` if not)', () => {
    const rules = readFileSync('firestore.rules', 'utf8')
    expect(codesInRules(rules)).toEqual(countries.map((c) => c.code))
  })

  it('round-trips through the generated block', () => {
    const codes = ['AD', 'AE', 'ZA']
    expect(codesInRules(`${BEGIN}\n${countriesBlock(codes)}\n${END}`)).toEqual(codes)
  })
})
