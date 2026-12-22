import { render, screen } from '@testing-library/react'
import { Timestamp } from 'firebase/firestore'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Round } from '@/firebase/model'
import { SpinLockNote } from './SpinLockNote'

const at = Timestamp.fromDate(new Date('2027-01-08T10:00:00Z'))

const round = (r: Partial<Round>): Round => ({
  number: 1,
  season: 2027,
  spinnerId: 'alice',
  turnIndex: 0,
  spunAt: Timestamp.fromDate(new Date('2027-01-03T16:00:00Z')),
  deadline: Timestamp.fromDate(new Date('2027-01-10T14:00:00Z')),
  country: 'ZA',
  rerolls: [],
  submissionStatus: {},
  flipped: {},
  ratedBy: {},
  ratingsRevealed: false,
  ...r,
})

describe('SpinLockNote', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-09T09:30:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('counts the cards still face down', () => {
    render(
      <SpinLockNote
        nextSpinner="Bob"
        round={round({
          submissionStatus: { alice: { at, late: false }, bob: { at, late: false } },
          flipped: { alice: true },
        })}
      />,
    )
    expect(
      screen.getByText(/unlocks once every card is flipped \(1 still face down\)/),
    ).toHaveTextContent('Next to spin: Bob.')
  })

  it('waits for a song or the deadline in an empty round', () => {
    render(<SpinLockNote nextSpinner="you" round={round({})} />)
    expect(screen.getByText(/unlocks once a song is in, or at the deadline/)).toBeInTheDocument()
  })

  it('shows nothing once the spin is unlocked', () => {
    const { container } = render(
      <SpinLockNote
        nextSpinner="Bob"
        round={round({
          submissionStatus: { alice: { at, late: false } },
          flipped: { alice: true },
        })}
      />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
