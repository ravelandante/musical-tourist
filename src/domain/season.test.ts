import { describe, expect, it } from 'vitest'
import { seasonOf } from '@/domain/season'

const JHB = 'Africa/Johannesburg'

describe('seasonOf', () => {
  it('is the calendar year of the spin', () => {
    expect(seasonOf(new Date('2027-01-03T16:00+02:00'), JHB)).toBe(2027)
    expect(seasonOf(new Date('2027-12-31T21:59Z'), JHB)).toBe(2027)
  })

  it("uses the group's time zone at the year boundary", () => {
    // 22:30 UTC on 31 Dec is already 00:30 on 1 Jan in Johannesburg.
    expect(seasonOf(new Date('2027-12-31T22:30Z'), JHB)).toBe(2028)
    expect(seasonOf(new Date('2027-12-31T22:30Z'), 'UTC')).toBe(2027)
  })
})
