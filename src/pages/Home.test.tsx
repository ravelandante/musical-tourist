import { render, screen, within } from '@testing-library/react'
import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@/domain'
import type { Group, Round } from '@/firebase/model'
import { MemberContext } from '@/session/MemberContext'
import type { MemberWithId } from '@/session/useMembers'
import { Home } from './Home'

const state = vi.hoisted(() => ({
  rounds: {} as Record<string, Round | null>,
  now: new Date('2027-01-05T10:00:00Z'),
}))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useRound', () => ({
  useRound: (id: string | null) => (id === null ? null : (state.rounds[id] ?? null)),
}))
vi.mock('@/session/useNow', () => ({ useNow: () => state.now }))
vi.mock('@/session/useActivity', () => ({ useActivity: () => [] }))
vi.mock('@/session/useMySubmission', () => ({ useMySubmission: () => null }))
vi.mock('@/session/useMemberSeason', () => ({ useMemberSeason: () => null }))
vi.mock('@/session/useFlippedSubmissions', () => ({ useFlippedSubmissions: () => new Map() }))
vi.mock('@/session/useRatings', () => ({ useRatings: () => ({ mine: null, all: null }) }))

const member = (uid: string, displayName: string): [string, MemberWithId] => [
  uid,
  { uid, displayName, colour: '#123456', joinedAt: null },
]
const members = new Map([member('ann', 'Ann'), member('bob', 'Bob'), member('cat', 'Cat')])
vi.mock('@/session/useMembers', () => ({ useMembers: () => members }))

const at = Timestamp.now()
function round(overrides: Partial<Round> = {}): Round {
  return {
    number: 2,
    season: 2027,
    spinnerId: 'ann',
    turnIndex: 0,
    spunAt: Timestamp.fromDate(new Date('2027-01-03T16:00:00Z')),
    deadline: Timestamp.fromDate(new Date('2027-01-10T14:00:00Z')),
    country: 'PE',
    rerolls: [],
    submissionStatus: {},
    flipped: {},
    ratedBy: {},
    ratingsRevealed: false,
    ...overrides,
  }
}

function group(currentRoundId: string | null, nextSpinnerId = 'bob'): Group {
  return {
    name: 'Test',
    timezone: 'Africa/Johannesburg',
    memberIds: ['ann', 'bob', 'cat'],
    adminIds: [],
    config: DEFAULT_CONFIG,
    state: { currentRoundId, nextSpinnerId, cycle: 1, playedThisCycle: [] },
  }
}

function renderHome(uid: string, g: Group) {
  return render(
    <MemoryRouter>
      <MemberContext value={{ user: { uid } as User, group: g }}>
        <Home />
      </MemberContext>
    </MemoryRouter>,
  )
}

const AFTER_DEADLINE = new Date('2027-01-10T15:00:00Z')

describe('Home', () => {
  beforeEach(() => {
    state.rounds = {}
    state.now = new Date('2027-01-05T10:00:00Z')
  })

  it('before the first spin, offers the spin to whoever is first', () => {
    renderHome('bob', group(null))
    expect(screen.getByRole('heading', { level: 1, name: 'Ready for the first spin' }))
    expect(screen.getByRole('link', { name: 'Spin the next country' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Spin wheel' })).not.toBeInTheDocument()
  })

  it('shows the round as a ticket and asks for your song', () => {
    state.rounds = { '2': round() }
    renderHome('bob', group('2'))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Round 2: 🇵🇪Peru')
    expect(screen.getByRole('heading', { name: /Find a song from .*Peru/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Submit your song' })).toBeInTheDocument()
    // The time left is on the ticket only.
    expect(screen.getAllByText(/Due in/)).toHaveLength(1)
  })

  it('offers the spinner the re-roll on the ticket, and nobody else', () => {
    const spunAt = Timestamp.fromDate(new Date())
    state.rounds = { '2': round({ spunAt }) }
    const { unmount } = renderHome('ann', group('2'))
    const ticket = screen.getByRole('region', { name: /Round 2/ })
    expect(within(ticket).getByRole('button', { name: 'Re-roll' })).toBeInTheDocument()
    unmount()
    renderHome('bob', group('2'))
    expect(screen.queryByRole('button', { name: 'Re-roll' })).not.toBeInTheDocument()
  })

  it('checks you in once your song is in, naming who is still to come', () => {
    state.rounds = { '2': round({ submissionStatus: { bob: { at, late: false } } }) }
    renderHome('bob', group('2'))
    expect(screen.getByRole('heading', { name: "You're checked in" })).toBeInTheDocument()
    expect(screen.getByText('Waiting on Ann and Cat.')).toBeInTheDocument()
  })

  it('keeps you checked in until the deadline once everyone is in', () => {
    const all = { ann: { at, late: false }, bob: { at, late: false }, cat: { at, late: false } }
    state.rounds = { '2': round({ submissionStatus: all }) }
    renderHome('bob', group('2'))
    expect(screen.getByRole('heading', { name: "You're checked in" })).toBeInTheDocument()
    expect(screen.getByText(/Everyone's in\. Cards can be flipped after/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Flip/ })).not.toBeInTheDocument()
  })

  it('moves to presenting once the deadline has passed', () => {
    state.now = AFTER_DEADLINE
    const all = { ann: { at, late: false }, bob: { at, late: false }, cat: { at, late: false } }
    state.rounds = { '2': round({ submissionStatus: all, flipped: { ann: true } }) }
    renderHome('bob', group('2'))
    expect(screen.getByRole('heading', { name: 'Time to present' })).toBeInTheDocument()
    expect(screen.getByText(/2 cards to flip below/)).toBeInTheDocument()
  })

  it('waits for the next spinner once the round is done, and stamps the ticket', () => {
    const done = { ann: { at, late: false }, bob: { at, late: false } }
    state.rounds = {
      '2': round({
        submissionStatus: done,
        flipped: { ann: true, bob: true },
        ratedBy: { ann: true },
      }),
    }
    renderHome('ann', group('2', 'cat'))
    expect(screen.getByRole('heading', { name: 'Waiting for Cat to spin' })).toBeInTheDocument()
    expect(screen.getByText('Visited')).toBeInTheDocument()
  })

  it('still takes a late song from the next spinner who never sent one', () => {
    const done = { ann: { at, late: false }, cat: { at, late: false } }
    state.rounds = { '2': round({ submissionStatus: done, flipped: { ann: true, cat: true } }) }
    renderHome('bob', group('2', 'bob'))
    expect(screen.getByRole('heading', { name: 'Submit your song' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Spin the next country' })).toBeInTheDocument()
  })

  it('asks the next spinner to rate first, with their turn below the postcards', () => {
    const done = { ann: { at, late: false }, bob: { at, late: false } }
    const flipped: Round['flipped'] = { ann: true, bob: true }
    state.rounds = { '2': round({ submissionStatus: done, flipped }) }
    const { unmount } = renderHome('bob', group('2', 'bob'))
    const postcards = () => screen.getByRole('region', { name: /^Postcards/ })
    const link = () => screen.getByRole('link', { name: 'Spin the next country' })
    const follows = (a: Element, b: Element) =>
      !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.getByRole('heading', { name: 'Rate the other song' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Spin wheel' })).not.toBeInTheDocument()
    expect(follows(postcards(), link())).toBe(true)
    unmount()

    // Once they've rated, it's the one thing left to do, so it moves up into the action card.
    state.rounds = { '2': round({ submissionStatus: done, flipped, ratedBy: { bob: true } }) }
    renderHome('bob', group('2', 'bob'))
    expect(follows(link(), postcards())).toBe(true)
  })

  it('keeps your song editable while presenting, until your card is flipped', () => {
    state.now = AFTER_DEADLINE
    const all = { ann: { at, late: false }, bob: { at, late: false }, cat: { at, late: false } }
    state.rounds = { '2': round({ submissionStatus: all, flipped: { ann: true } }) }
    renderHome('bob', group('2'))
    expect(screen.getByRole('heading', { name: 'Time to present' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Submit your song' })).toBeInTheDocument()
  })

  it('drops your song from the card once your card is flipped', () => {
    state.now = AFTER_DEADLINE
    const all = { ann: { at, late: false }, bob: { at, late: false }, cat: { at, late: false } }
    state.rounds = { '2': round({ submissionStatus: all, flipped: { bob: true } }) }
    renderHome('bob', group('2'))
    expect(screen.getByRole('heading', { name: 'Time to present' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Submit your song' })).not.toBeInTheDocument()
  })
})
