import { describe, expect, it } from 'vitest'
import { canReroll } from '@/domain/reroll'
import { DEFAULT_CONFIG } from '@/domain/types'

const spunAt = new Date('2027-01-03T18:00+02:00')
const round = { spinnerId: 'alice', spunAt, submissionStatus: {} }
const minutesLater = (m: number) => new Date(spunAt.getTime() + m * 60 * 1000)
const season = (rerollsUsed: number) => ({ rerollsUsed, rejected: [] })

describe('canReroll', () => {
  it('allows the spinner within the window', () => {
    expect(canReroll(round, 'alice', minutesLater(5), season(0), DEFAULT_CONFIG)).toEqual({
      ok: true,
    })
  })

  it('allows a spinner with no season record yet', () => {
    expect(canReroll(round, 'alice', minutesLater(5), undefined, DEFAULT_CONFIG).ok).toBe(true)
  })

  it('refuses anyone but the spinner', () => {
    expect(canReroll(round, 'bob', minutesLater(5), season(0), DEFAULT_CONFIG)).toEqual({
      ok: false,
      reason: 'not-spinner',
    })
  })

  it('allows it at exactly 60 minutes, and not after', () => {
    expect(canReroll(round, 'alice', minutesLater(60), season(0), DEFAULT_CONFIG).ok).toBe(true)
    expect(canReroll(round, 'alice', minutesLater(60.01), season(0), DEFAULT_CONFIG)).toEqual({
      ok: false,
      reason: 'window-closed',
    })
  })

  it('allows the 5th re-roll but not a 6th', () => {
    expect(canReroll(round, 'alice', minutesLater(5), season(4), DEFAULT_CONFIG).ok).toBe(true)
    expect(canReroll(round, 'alice', minutesLater(5), season(5), DEFAULT_CONFIG)).toEqual({
      ok: false,
      reason: 'no-rerolls-left',
    })
  })

  it('uses the limits from config', () => {
    const config = { rerollsPerSeason: 1, rerollWindowMins: 10 }
    expect(canReroll(round, 'alice', minutesLater(11), season(0), config).ok).toBe(false)
    expect(canReroll(round, 'alice', minutesLater(5), season(1), config).ok).toBe(false)
  })

  it('refuses once anyone has submitted', () => {
    const submitted = { ...round, submissionStatus: { bob: { late: false } } }
    expect(canReroll(submitted, 'alice', minutesLater(5), season(0), DEFAULT_CONFIG)).toEqual({
      ok: false,
      reason: 'has-submissions',
    })
  })
})
