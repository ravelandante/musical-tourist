import { render, screen } from '@testing-library/react'
import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG, type Activity } from '@/domain'
import type { Group, Round, Submission } from '@/firebase/model'
import { MemberContext } from '@/session/MemberContext'
import type { MemberWithId } from '@/session/useMembers'
import { JournalRound } from './JournalRound'

const state = vi.hoisted(() => ({
  rounds: new Map<string, Round>(),
  loading: false,
  requested: [] as (string | null)[],
  songs: new Map<string, Submission>(),
  activity: [] as Activity[],
}))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useRound', () => ({
  useRound: (id: string | null) => {
    state.requested.push(id)
    if (id === null) return null
    return state.loading ? undefined : (state.rounds.get(id) ?? null)
  },
}))
vi.mock('@/session/useActivity', () => ({ useActivity: () => state.activity }))
vi.mock('@/session/useFlippedSubmissions', () => ({
  useFlippedSubmissions: () => state.songs,
}))
vi.mock('@/session/useRatings', () => ({ useRatings: () => ({ mine: null, all: new Map() }) }))

const member = (uid: string, displayName: string): [string, MemberWithId] => [
  uid,
  { uid, displayName, colour: '#123456', joinedAt: Timestamp.fromDate(new Date('2026-12-01')) },
]
const members = new Map([member('alice', 'Alice'), member('bob', 'Bob'), member('cara', 'Cara')])
vi.mock('@/session/useMembers', () => ({ useMembers: () => members }))

const group: Group = {
  name: 'Test',
  timezone: 'Africa/Johannesburg',
  memberIds: ['alice', 'bob', 'cara'],
  config: DEFAULT_CONFIG,
  state: { currentRoundId: '3', nextSpinnerId: 'alice', cycle: 1, playedThisCycle: [] },
}

const at = Timestamp.now()
function round(number: number, overrides: Partial<Round> = {}): Round {
  return {
    number,
    season: 2027,
    spinnerId: 'bob',
    turnIndex: 1,
    spunAt: Timestamp.fromDate(new Date('2027-01-03T16:00:00Z')),
    deadline: Timestamp.fromDate(new Date('2027-01-10T14:00:00Z')),
    country: 'PE',
    rerolls: [],
    submissionStatus: { alice: { at, late: false }, bob: { at, late: true } },
    flipped: { alice: true, bob: true },
    ratedBy: {},
    ratingsRevealed: true,
    ...overrides,
  }
}

const song = (title: string): Submission => ({
  link: 'https://example.com/not-embeddable',
  title,
  artist: 'Someone',
  notes: '',
  tags: [],
  year: null,
  foundHow: '',
  edited: false,
})

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <MemberContext value={{ user: { uid: 'alice' } as User, group }}>
        <Routes>
          <Route path="/" element={<p>Home page</p>} />
          <Route path="/journal/:n" element={<JournalRound />} />
        </Routes>
      </MemberContext>
    </MemoryRouter>,
  )
}

describe('JournalRound', () => {
  beforeEach(() => {
    state.rounds = new Map([['2', round(2)]])
    state.loading = false
    state.requested = []
    state.songs = new Map([
      ['alice', song('Valicha')],
      ['bob', song('El cóndor pasa')],
    ])
    state.activity = []
  })

  it("shows the round's ticket, postcards, who made it and its title", () => {
    renderAt('/journal/2')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Round 2: 🇵🇪Peru')
    expect(screen.getByText('Visited')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Journal' })).toHaveAttribute('href', '/journal')
    expect(screen.getByText('Valicha')).toBeInTheDocument()
    expect(screen.getByText('El cóndor pasa')).toBeInTheDocument()
    expect(screen.getByText('On time: Alice · Late: Bob · Missed: Cara')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(document.title).toMatch(/^Round 2 · 🇵🇪 Peru/)
  })

  it("folds the round's log away at the foot", () => {
    state.activity = [{ type: 'spin', actorId: 'bob', at: new Date(), payload: { country: 'PE' } }]
    renderAt('/journal/2')
    expect(screen.getByText('Round log (1)')).toBeInTheDocument()
  })

  it('says when a round had no songs', () => {
    state.rounds.set('2', round(2, { submissionStatus: {}, flipped: {} }))
    renderAt('/journal/2')
    expect(screen.getByText('No songs this round.')).toBeInTheDocument()
    expect(screen.getByText('Missed: Alice, Bob, and Cara')).toBeInTheDocument()
  })

  it('sends the current round to Home', () => {
    renderAt('/journal/3')
    expect(screen.getByText('Home page')).toBeInTheDocument()
    expect(state.requested.every((id) => id === null)).toBe(true)
  })

  it('shows loading while the round loads', () => {
    state.loading = true
    renderAt('/journal/2')
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
  })

  it.each(['9', 'abc', '02'])('says there is no round %s', (n) => {
    renderAt(`/journal/${n}`)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`No round ${n}`)
  })
})
