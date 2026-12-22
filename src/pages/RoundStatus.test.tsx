import { render, screen, within } from '@testing-library/react'
import { Timestamp } from 'firebase/firestore'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Round } from '@/firebase/model'
import type { MemberWithId } from '@/session/useMembers'
import { RoundStatus } from './RoundStatus'

const DEADLINE = new Date('2027-01-10T14:00:00Z')

const round = (submissionStatus: Round['submissionStatus'] = {}): Round => ({
  number: 1,
  season: 2027,
  spinnerId: 'alice',
  turnIndex: 0,
  spunAt: Timestamp.fromDate(new Date('2027-01-03T16:00:00Z')),
  deadline: Timestamp.fromDate(DEADLINE),
  country: 'ZA',
  rerolls: [],
  submissionStatus,
  flipped: {},
  ratedBy: {},
  ratingsRevealed: false,
})

const member = (uid: string, displayName: string): [string, MemberWithId] => [
  uid,
  { uid, displayName, colour: '#123456', joinedAt: null },
]
const members = new Map([member('alice', 'Alice'), member('bob', 'Bob'), member('cara', 'Cara')])

const renderStatus = (r: Round) =>
  render(
    <RoundStatus
      round={r}
      memberIds={['alice', 'bob', 'cara']}
      members={members}
      tz="Africa/Johannesburg"
    />,
  )

describe('RoundStatus', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-08T09:30:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows who has submitted, on time or late, and who is still waiting', () => {
    const at = Timestamp.now()
    renderStatus(round({ alice: { at, late: false }, cara: { at, late: true } }))

    expect(screen.getByRole('heading', { name: 'Submitted: 2 / 3' })).toBeInTheDocument()
    const rows = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual(['Alice✓ on time', 'Bobwaiting', 'Cara⏰ late'])
  })

  it('counts down to the deadline', () => {
    renderStatus(round())
    expect(screen.getByText('Due in 2 days 4 h')).toBeInTheDocument()
  })

  it('says when the deadline has passed', () => {
    vi.setSystemTime(new Date('2027-01-10T15:00:00Z'))
    renderStatus(round())
    expect(screen.getByText(/Deadline passed/)).toBeInTheDocument()
  })
})
