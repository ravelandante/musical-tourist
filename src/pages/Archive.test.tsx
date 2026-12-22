import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@/domain'
import type { Group, Rating, Round, Submission } from '@/firebase/model'
import { MemberContext } from '@/session/MemberContext'
import type { MemberWithId } from '@/session/useMembers'
import { Archive } from './Archive'

const state = vi.hoisted(() => ({
  rounds: undefined as [string, Round][] | undefined,
  songs: new Map<string, Submission>(),
  ratings: null as Map<string, Rating> | null,
  songRequests: [] as string[][],
}))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useArchive', () => ({ useArchive: () => state.rounds }))
vi.mock('@/session/useFlippedSubmissions', () => ({
  useFlippedSubmissions: (_roundId: string, uids: string[]) => {
    state.songRequests.push(uids)
    return state.songs
  },
}))
vi.mock('@/session/useRatings', () => ({
  useRatings: () => ({ mine: null, all: state.ratings }),
}))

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
    spinnerId: 'alice',
    turnIndex: 0,
    spunAt: Timestamp.fromDate(new Date(`2027-01-0${number}T16:00:00Z`)),
    deadline: Timestamp.fromDate(new Date('2027-01-10T14:00:00Z')),
    country: 'FR',
    rerolls: [],
    submissionStatus: {},
    flipped: {},
    ratedBy: {},
    ratingsRevealed: false,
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

const CATS = [
  { id: 'vibe', label: 'Vibe' },
  { id: 'place', label: 'Sense of place' },
]

function renderArchive() {
  return render(
    <MemoryRouter>
      <MemberContext value={{ user: { uid: 'alice' } as User, group }}>
        <Archive />
      </MemberContext>
    </MemoryRouter>,
  )
}

describe('Archive', () => {
  beforeEach(() => {
    state.rounds = undefined
    state.songs = new Map()
    state.ratings = null
    state.songRequests = []
  })

  it('says when there is nothing yet', () => {
    state.rounds = []
    renderArchive()
    expect(screen.getByText(/No finished rounds yet/)).toBeInTheDocument()
  })

  it('lists rounds in the order given, without loading any songs', () => {
    state.rounds = [
      ['2', round(2, { country: 'PE', spinnerId: 'bob' })],
      ['1', round(1)],
    ]
    renderArchive()
    const lines = screen
      .getAllByRole('group')
      .map((d) => d.querySelector('summary > span')?.textContent)
    expect(lines[0]).toMatch(/^Round 2 · 🇵🇪 Peru · spun by Bob · /)
    expect(lines[1]).toMatch(/^Round 1 · 🇫🇷 France · spun by Alice · /)
    expect(state.songRequests).toEqual([])
  })

  it('opens a round to its songs, scores and who missed', async () => {
    state.rounds = [
      [
        '1',
        round(1, {
          submissionStatus: { alice: { at, late: false }, bob: { at, late: true } },
          flipped: { alice: true, bob: true },
        }),
      ],
    ]
    state.songs = new Map([
      ['alice', song('Pata Pata')],
      ['bob', song('Malaika')],
    ])
    state.ratings = new Map<string, Rating>([
      ['alice', { scores: { bob: { vibe: 4, place: 2 } }, categoriesSnapshot: CATS }],
      ['bob', { scores: { alice: { vibe: 5, place: 5 } }, categoriesSnapshot: CATS }],
      [
        'cara',
        {
          scores: { alice: { vibe: 3, place: 5 }, bob: { vibe: 2, place: 4 } },
          categoriesSnapshot: CATS,
        },
      ],
    ])
    renderArchive()
    await userEvent.click(screen.getByText(/^Round 1/))

    const alice = screen.getByRole('article', { name: "Alice's song" })
    expect(within(alice).getByText('Pata Pata')).toBeInTheDocument()
    expect(
      within(alice)
        .getByText(/4\.5 ★/)
        .closest('p'),
    ).toHaveTextContent('4.5 ★ · Vibe 4.0 · Sense of place 5.0')
    const bob = screen.getByRole('article', { name: "Bob's song" })
    expect(within(bob).getByText('⏰ late')).toBeInTheDocument()
    expect(within(bob).getByText('Malaika')).toBeInTheDocument()
    expect(screen.getByText('Missed: Cara')).toBeInTheDocument()
  })

  it('says when a round had no songs', async () => {
    state.rounds = [['1', round(1)]]
    renderArchive()
    await userEvent.click(screen.getByText(/^Round 1/))
    expect(screen.getByText('No songs this round.')).toBeInTheDocument()
  })
})
