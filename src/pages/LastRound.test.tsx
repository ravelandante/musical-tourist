import { render, screen, within } from '@testing-library/react'
import { Timestamp } from 'firebase/firestore'
import { describe, expect, it } from 'vitest'
import type { Round } from '@/firebase/model'
import type { MemberWithId } from '@/session/useMembers'
import { LastRound } from './LastRound'

const SPUN = new Date('2027-01-03T16:00:00Z')
const at = Timestamp.fromDate(new Date('2027-01-08T10:00:00Z'))

const round: Round = {
  number: 3,
  season: 2027,
  spinnerId: 'alice',
  turnIndex: 0,
  spunAt: Timestamp.fromDate(SPUN),
  deadline: Timestamp.fromDate(new Date('2027-01-10T14:00:00Z')),
  country: 'FR',
  rerolls: [],
  submissionStatus: { alice: { at, late: false }, cara: { at, late: true } },
  flipped: { alice: true, cara: true },
  ratedBy: {},
  ratingsRevealed: false,
}

const member = (uid: string, displayName: string, joined: Date | null): [string, MemberWithId] => [
  uid,
  {
    uid,
    displayName,
    colour: '#123456',
    joinedAt: joined && Timestamp.fromDate(joined),
  },
]

describe('LastRound', () => {
  it('shows who was on time, late or missed', () => {
    const before = new Date('2026-12-20T10:00:00Z')
    const members = new Map([
      member('alice', 'Alice', before),
      member('bob', 'Bob', before),
      member('cara', 'Cara', null),
      member('dan', 'Dan', new Date('2027-01-05T10:00:00Z')),
    ])
    render(
      <LastRound round={round} memberIds={['alice', 'bob', 'cara', 'dan']} members={members} />,
    )

    expect(screen.getByRole('heading', { name: 'Last round: 3, 🇫🇷 France' })).toBeInTheDocument()
    const rows = within(screen.getByRole('list')).getAllByRole('listitem')
    // Dan joined after the spin and sent nothing, so they weren't in the round.
    expect(rows.map((r) => r.textContent)).toEqual(['Alice✓ on time', 'Bob✗ missed', 'Cara⏰ late'])
  })
})
