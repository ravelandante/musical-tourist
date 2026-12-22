import { describe, expect, it } from 'vitest'
import { deadlineOptions } from '@/domain/deadline'

const JHB = 'Africa/Johannesburg' // UTC+2, no DST

/** A SAST wall-clock time as an ISO string with offset. */
const sast = (local: string) => new Date(`${local}+02:00`)

describe('deadlineOptions', () => {
  it('defaults to the coming Sunday after a Sunday-evening spin', () => {
    // Sun 3 Jan 2027, 18:00 — right after the reveal.
    const o = deadlineOptions(sast('2027-01-03T18:00'), JHB)
    expect(o.thisSunday).toEqual(sast('2027-01-10T16:00'))
    expect(o.sundayAfter).toEqual(sast('2027-01-17T16:00'))
    expect(o.default).toEqual(o.thisSunday)
  })

  it('uses the same day when spun on a Sunday before 16:00', () => {
    const o = deadlineOptions(sast('2027-01-03T10:00'), JHB)
    expect(o.thisSunday).toEqual(sast('2027-01-03T16:00'))
    expect(o.sundayAfter).toEqual(sast('2027-01-10T16:00'))
    expect(o.default).toEqual(o.sundayAfter)
  })

  it('skips to next week when spun exactly at Sunday 16:00', () => {
    const o = deadlineOptions(sast('2027-01-03T16:00'), JHB)
    expect(o.thisSunday).toEqual(sast('2027-01-10T16:00'))
  })

  it('defaults to this Sunday when it is exactly 3 days away', () => {
    const o = deadlineOptions(sast('2027-01-07T16:00'), JHB) // Thursday
    expect(o.default).toEqual(sast('2027-01-10T16:00'))
  })

  it('defaults to the Sunday after when this Sunday is under 3 days away', () => {
    const o = deadlineOptions(sast('2027-01-07T16:01'), JHB)
    expect(o.thisSunday).toEqual(sast('2027-01-10T16:00'))
    expect(o.default).toEqual(sast('2027-01-17T16:00'))
  })

  it('respects a different minimum from config', () => {
    const o = deadlineOptions(sast('2027-01-07T16:01'), JHB, 2)
    expect(o.default).toEqual(o.thisSunday)
  })

  it('crosses month and year boundaries', () => {
    const o = deadlineOptions(sast('2026-12-30T09:00'), JHB) // Wednesday
    expect(o.thisSunday).toEqual(sast('2027-01-03T16:00'))
    expect(o.sundayAfter).toEqual(sast('2027-01-10T16:00'))
    expect(o.default).toEqual(o.thisSunday)
  })

  it('uses the group time zone, not UTC, to decide the day', () => {
    // Sat 23:30 UTC is already Sunday 01:30 in Johannesburg.
    const o = deadlineOptions(new Date('2027-01-02T23:30Z'), JHB)
    expect(o.thisSunday).toEqual(sast('2027-01-03T16:00'))
  })

  it('handles a DST change between spin and deadline', () => {
    // Europe/London springs forward on Sun 28 Mar 2027 at 01:00 UTC.
    const o = deadlineOptions(new Date('2027-03-25T12:00Z'), 'Europe/London')
    expect(o.thisSunday).toEqual(new Date('2027-03-28T16:00+01:00'))
  })
})
