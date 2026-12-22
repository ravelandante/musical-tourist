import { describe, expect, it } from 'vitest'
import { submissionStatus } from '@/domain/submission'

const deadline = new Date('2027-01-10T16:00+02:00')
const nextSpin = new Date('2027-01-17T18:00+02:00')
const at = (iso: string) => new Date(`${iso}+02:00`)

describe('submissionStatus', () => {
  it('is on time before the deadline', () => {
    expect(submissionStatus(at('2027-01-08T12:00'), deadline, null)).toBe('on-time')
  })

  it('is on time at exactly the deadline', () => {
    expect(submissionStatus(deadline, deadline, null)).toBe('on-time')
  })

  it('is late after the deadline', () => {
    expect(submissionStatus(at('2027-01-10T16:01'), deadline, null)).toBe('late')
    expect(submissionStatus(at('2027-01-15T09:00'), deadline, nextSpin)).toBe('late')
  })

  it('is pending with nothing submitted while the round is current', () => {
    expect(submissionStatus(null, deadline, null)).toBe('pending')
  })

  it('is missed with nothing submitted by the next spin', () => {
    expect(submissionStatus(null, deadline, nextSpin)).toBe('missed')
  })

  it('is missed if submitted at or after the next spin', () => {
    expect(submissionStatus(nextSpin, deadline, nextSpin)).toBe('missed')
  })

  it('keeps an on-time submission on time after the next spin', () => {
    expect(submissionStatus(at('2027-01-08T12:00'), deadline, nextSpin)).toBe('on-time')
  })
})
