import { describe, expect, it } from 'vitest'
import { countries } from '@/data/countries'
import { checkDigit, memberMrz, MRZ_LENGTH, mrzText, roundMrz } from './mrz'

const tz = 'Africa/Johannesburg'

const round = (overrides: Partial<Parameters<typeof roundMrz>[0]> = {}) =>
  roundMrz({
    number: 1,
    countryCode: 'JP',
    countryName: 'Japan',
    spinnerName: 'Fynn',
    spunAt: new Date('2027-01-03T16:00:00Z'),
    deadline: new Date('2027-01-10T14:00:00Z'),
    tz,
    ...overrides,
  })

describe('mrzText', () => {
  it.each([
    ["Côte d'Ivoire", 'COTE<DIVOIRE'],
    ['Guinea-Bissau', 'GUINEA<BISSAU'],
    ['St. Kitts & Nevis', 'ST<KITTS<NEVIS'],
    ['Øystein Æsir', 'OYSTEIN<AESIR'],
    ['Weiß', 'WEISS'],
    ['Åland', 'ALAND'],
    ['  Ann 2 ', 'ANN<2'],
    ['日本', ''],
    ['Yuki 雪', 'YUKI'],
    ['…', ''],
  ])('spells %s as %s', (text, expected) => {
    expect(mrzText(text)).toBe(expected)
  })
})

describe('checkDigit', () => {
  // The worked examples in ICAO Doc 9303.
  it.each([
    ['520727', '3'],
    ['L898902C3', '6'],
    ['740812', '2'],
    ['ZE184226B<<<<<', '1'],
  ])('of %s is %s', (field, digit) => {
    expect(checkDigit(field)).toBe(digit)
  })
})

describe('roundMrz', () => {
  it('gives the country and spinner, then the number, code and dates', () => {
    expect(round()).toEqual([
      'R<JP<JAPAN<<FYNN<<<<<<<<<<<<<<<<<<<<',
      '0011JP<27010352701105<<<<<<<<<<<<<<<',
    ])
  })

  it("dates a round in the group's time zone", () => {
    expect(round({ spunAt: new Date('2027-01-02T23:00:00Z') })[1]).toContain('JP<2701035')
  })

  it('cuts a long country rather than losing the spinner', () => {
    const [line] = round({
      countryCode: 'GS',
      countryName: 'South Georgia and the South Sandwich Islands',
    })
    expect(line).toMatch(/^R<GS<SOUTH<GEORGIA.*<<FYNN$/)
  })

  it('is always two lines of 36 from the strip alphabet, for every country', () => {
    for (const { code, name } of countries) {
      for (const spinnerName of ['Fynn', '', 'A Very Long Name Of Forty Characters Yes']) {
        for (const line of round({ countryCode: code, countryName: name, spinnerName })) {
          expect(line).toHaveLength(MRZ_LENGTH)
          expect(line).toMatch(/^[A-Z0-9<]+$/)
        }
      }
    }
  })
})

describe('memberMrz', () => {
  const member = {
    groupName: 'Dev group',
    name: 'Alice',
    colour: '#c0392b',
    joinedAt: new Date('2026-12-15T12:00:00Z'),
    tz,
  }

  it('gives the group and name, then the colour and the date joined', () => {
    const [top, bottom] = memberMrz(member)
    expect(top).toBe('P<DEV<GROUP<<ALICE<<<<<<<<<<<<<<<<<<')
    expect(bottom).toMatch(/^C0392B\d<261215\d<+$/)
    expect(bottom).toHaveLength(MRZ_LENGTH)
  })

  it('fills in for a missing date', () => {
    expect(memberMrz({ ...member, joinedAt: null })[1]).toMatch(/^C0392B\d<<<<<<<0<+$/)
  })
})
