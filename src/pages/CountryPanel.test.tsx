import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@/domain'
import type { Group, Rating, Round, Submission } from '@/firebase/model'
import { MemberContext } from '@/session/MemberContext'
import type { MemberWithId } from '@/session/useMembers'
import { CountryPanel } from './CountryPanel'

const state = vi.hoisted(() => ({
  songs: new Map<string, Submission>(),
  ratings: null as Map<string, Rating> | null,
  songRequests: [] as string[],
}))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useFlippedSubmissions', () => ({
  useFlippedSubmissions: (roundId: string) => {
    state.songRequests.push(roundId)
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
const members = new Map([member('alice', 'Alice'), member('bob', 'Bob')])
vi.mock('@/session/useMembers', () => ({ useMembers: () => members }))

const group: Group = {
  name: 'Test',
  timezone: 'Africa/Johannesburg',
  memberIds: ['alice', 'bob'],
  config: DEFAULT_CONFIG,
  state: { currentRoundId: '3', nextSpinnerId: 'alice', cycle: 1, playedThisCycle: [] },
}

const at = Timestamp.fromDate(new Date('2027-01-01'))
function round(number: number, country: string, owners: string[], spinnerId = 'alice'): Round {
  return {
    number,
    season: 2027,
    spinnerId,
    turnIndex: 0,
    spunAt: Timestamp.fromDate(new Date(`2027-01-0${number}T16:00:00Z`)),
    deadline: at,
    country,
    rerolls: [],
    submissionStatus: Object.fromEntries(owners.map((o) => [o, { at, late: false }])),
    flipped: Object.fromEntries(owners.map((o) => [o, true])),
    ratedBy: {},
    ratingsRevealed: true,
  }
}

const song = (title: string): Submission => ({
  link: 'https://example.com/not-embeddable',
  title,
  artist: 'Someone',
  notes: 'Heard it on the radio',
  tags: [],
  year: null,
  foundHow: '',
  edited: false,
})

const rounds: [string, Round][] = [
  ['1', round(1, 'FR', ['alice', 'bob'])],
  ['2', round(2, 'PE', [], 'bob')],
  ['3', round(3, 'JP', ['bob'], 'bob')],
]

function renderPanel(code: string, onClose = () => {}) {
  return render(
    <MemoryRouter>
      <MemberContext value={{ user: { uid: 'alice' } as User, group }}>
        <CountryPanel code={code} rounds={rounds} onClose={onClose} />
      </MemberContext>
    </MemoryRouter>,
  )
}

describe('CountryPanel', () => {
  beforeEach(() => {
    state.songs = new Map()
    state.ratings = null
    state.songRequests = []
  })

  it("shows a place's songs, notes, scores and spinner", () => {
    state.songs = new Map([
      ['alice', song('La Mer')],
      ['bob', song('La Vie en rose')],
    ])
    state.ratings = new Map<string, Rating>([
      ['alice', { scores: { bob: { vibe: 4 } }, categoriesSnapshot: [] }],
      ['bob', { scores: { alice: { vibe: 5 } }, categoriesSnapshot: [] }],
    ])
    renderPanel('FR')
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('🇫🇷 France')
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(
      /^Round 1 · spun by Alice · /,
    )
    expect(screen.getByRole('article', { name: "Alice's song" })).toHaveTextContent('La Mer')
    expect(screen.getByRole('article', { name: "Bob's song" })).toHaveTextContent('4.0 ★')
    expect(screen.getAllByText('Heard it on the radio')).toHaveLength(2)
  })

  it('links each round to its Journal page', () => {
    renderPanel('FR')
    expect(screen.getByRole('link', { name: 'Round 1' })).toHaveAttribute('href', '/journal/1')
  })

  it('takes focus when it opens', () => {
    renderPanel('FR')
    expect(screen.getByRole('heading', { level: 2 })).toHaveFocus()
  })

  it('says when a place has not been visited', () => {
    renderPanel('ZA')
    expect(screen.getByText('Not visited yet.')).toBeInTheDocument()
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
  })

  it('lists a round with no songs', () => {
    renderPanel('PE')
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(/spun by Bob/)
    expect(screen.getByText('No songs this round.')).toBeInTheDocument()
  })

  it('links to the current round instead of reading its songs', () => {
    renderPanel('JP')
    expect(screen.getByRole('link', { name: /See this round/ })).toHaveAttribute('href', '/')
    expect(screen.queryByText('Not visited yet.')).not.toBeInTheDocument()
    expect(state.songRequests).toEqual([])
  })

  it('closes', async () => {
    const onClose = vi.fn()
    renderPanel('FR', onClose)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })
})
