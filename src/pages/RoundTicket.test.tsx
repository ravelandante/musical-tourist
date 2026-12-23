import { render, screen, within } from '@testing-library/react'
import { Timestamp } from 'firebase/firestore'
import { describe, expect, it, vi } from 'vitest'
import type { Round } from '@/firebase/model'
import type { MemberWithId } from '@/session/useMembers'
import { RoundTicket } from './RoundTicket'

vi.mock('@/session/useNow', () => ({ useNow: () => new Date('2027-01-08T14:00:00Z') }))

const member = (uid: string, displayName: string): [string, MemberWithId] => [
  uid,
  { uid, displayName, colour: '#123456', joinedAt: null },
]
const members = new Map([member('ann', 'Ann'), member('bob', 'Bob'), member('cat', 'Cat')])
const at = Timestamp.now()

function round(overrides: Partial<Round> = {}): Round {
  return {
    number: 7,
    season: 2027,
    spinnerId: 'ann',
    turnIndex: 0,
    spunAt: Timestamp.fromDate(new Date('2027-01-03T16:00:00Z')),
    deadline: Timestamp.fromDate(new Date('2027-01-10T14:00:00Z')),
    country: 'PE',
    rerolls: ['TD'],
    submissionStatus: { ann: { at, late: false }, cat: { at, late: true } },
    flipped: {},
    ratedBy: {},
    ratingsRevealed: false,
    ...overrides,
  }
}

const renderTicket = (r: Round) =>
  render(
    <RoundTicket
      round={r}
      memberIds={['ann', 'bob', 'cat']}
      members={members}
      nextSpinnerId="bob"
      tz="Africa/Johannesburg"
    />,
  )

describe('RoundTicket', () => {
  it('names the round, who spun it, what it was re-rolled from and the time left', () => {
    renderTicket(round())
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Round 7: 🇵🇪Peru')
    expect(screen.getByText('Ann · re-rolled from 🇹🇩 Chad')).toBeInTheDocument()
    expect(screen.getByText('Due in 2 days')).toBeInTheDocument()
  })

  it('numbers its fields for show only', () => {
    const { container } = renderTicket(round())
    const numbers = [...container.querySelectorAll('.field-number')]
    expect(numbers.map((n) => n.textContent)).toEqual(['1', '2', '3', '4', '5'])
    for (const n of numbers) expect(n.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it('has a machine-readable strip that screen readers skip', () => {
    renderTicket(round())
    const line = screen.getByText('R<PE<PERU<<ANN<<<<<<<<<<<<<<<<<<<<<<')
    expect(line.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(screen.getByText(/^007\dPE<270103\d270110\d<+$/)).toBeInTheDocument()
  })

  it("shows who's checked in on the stub, late ones included", () => {
    renderTicket(round())
    const list = screen.getByRole('list', { name: 'Checked in' })
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Ann: in', 'Bob: not yet', 'Cat: in, late'])
  })

  it('shows the turn order, marking who spun and who is next', () => {
    renderTicket(round())
    const order = screen.getByRole('list', { name: 'Turn order' })
    expect(
      within(order)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Annspun', 'Bobnext', 'Cat'])
  })

  it('is stamped once every card is flipped, and not before', () => {
    renderTicket(round())
    expect(screen.queryByText('Visited')).not.toBeInTheDocument()
  })

  it('stamps a finished round', () => {
    renderTicket(round({ flipped: { ann: true, cat: true } }))
    expect(screen.getByText('Visited')).toBeInTheDocument()
  })

  it('does not stamp a round nobody submitted to', () => {
    renderTicket(round({ submissionStatus: {} }))
    expect(screen.queryByText('Visited')).not.toBeInTheDocument()
  })

  it('as a past round: always stamped, the deadline as a date, and no turn order', () => {
    render(
      <RoundTicket
        round={round()}
        memberIds={['ann', 'bob', 'cat']}
        members={members}
        tz="Africa/Johannesburg"
        past
      />,
    )
    expect(screen.getByText('Visited')).toBeInTheDocument()
    expect(screen.queryByText('Due in 2 days')).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Turn order' })).not.toBeInTheDocument()
  })
})
