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
vi.mock('@/session/useMemberSeason', () => ({ useMemberSeason: () => undefined }))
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
  render(
    <MemoryRouter>
      <MemberContext value={{ user: { uid } as User, group: g }}>
        <Home />
      </MemberContext>
    </MemoryRouter>,
  )
}

describe('Home', () => {
  beforeEach(() => {
    state.rounds = {}
    state.now = new Date('2027-01-05T10:00:00Z')
  })

  it('before the first spin, offers the spin to whoever is first', () => {
    renderHome('bob', group(null))
    expect(screen.getByRole('heading', { level: 1, name: 'Ready for the first spin' }))
    expect(screen.getByRole('heading', { name: 'Your turn to spin' })).toBeInTheDocument()
  })

  it('shows the round as a ticket and asks for your song', () => {
    state.rounds = { '2': round() }
    renderHome('bob', group('2'))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Round 2: 🇵🇪Peru')
    expect(screen.getByRole('heading', { name: /Find a song from .*Peru/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Submit your song' })).toBeInTheDocument()
  })

  it('checks you in once your song is in, naming who is still to come', () => {
    state.rounds = { '2': round({ submissionStatus: { bob: { at, late: false } } }) }
    renderHome('bob', group('2'))
    expect(screen.getByRole('heading', { name: "You're checked in" })).toBeInTheDocument()
    expect(screen.getByText('Waiting on Ann and Cat.')).toBeInTheDocument()
  })

  it('moves to presenting once everyone is in', () => {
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

  it('links the last round, quietly, at the foot', () => {
    state.rounds = { '1': round({ number: 1, country: 'FR' }), '2': round() }
    renderHome('bob', group('2'))
    const link = screen.getByRole('link', { name: /Last round: 1/ })
    expect(link).toHaveAttribute('href', '/journal')
    expect(within(link).getByText(/France/)).toBeInTheDocument()
  })

  it('still takes a late song from the next spinner who never sent one', () => {
    const done = { ann: { at, late: false }, cat: { at, late: false } }
    state.rounds = { '2': round({ submissionStatus: done, flipped: { ann: true, cat: true } }) }
    renderHome('bob', group('2', 'bob'))
    expect(screen.getByRole('heading', { name: 'Your turn to spin' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Submit your song' })).toBeInTheDocument()
  })

  it('keeps your song editable while presenting, until your card is flipped', () => {
    const all = { ann: { at, late: false }, bob: { at, late: false }, cat: { at, late: false } }
    state.rounds = { '2': round({ submissionStatus: all, flipped: { ann: true } }) }
    renderHome('bob', group('2'))
    expect(screen.getByRole('heading', { name: 'Time to present' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Submit your song' })).toBeInTheDocument()
  })

  it('drops your song from the card once your card is flipped', () => {
    const all = { ann: { at, late: false }, bob: { at, late: false }, cat: { at, late: false } }
    state.rounds = { '2': round({ submissionStatus: all, flipped: { bob: true } }) }
    renderHome('bob', group('2'))
    expect(screen.getByRole('heading', { name: 'Time to present' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Submit your song' })).not.toBeInTheDocument()
  })
})
