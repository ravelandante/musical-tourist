import { render, screen } from '@testing-library/react'
import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { countries } from '@/data/countries'
import { DEFAULT_CONFIG } from '@/domain'
import type { Group, Rating, Round } from '@/firebase/model'
import type { MapData } from '@/session/useMapData'
import { MemberContext } from '@/session/MemberContext'
import MapPage from './MapPage'

const state = vi.hoisted(() => ({ data: undefined as MapData | undefined }))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useMapData', () => ({ useMapData: () => state.data }))
// The shapes themselves are WorldMap's business; here only what it's given matters.
vi.mock('./WorldMap', () => ({
  WorldMap: (props: { current: string | null; scores?: Map<string, unknown> }) => (
    <p data-testid="map">
      current {String(props.current)}, scored {[...(props.scores?.keys() ?? [])].join(' ')}
    </p>
  ),
}))

const at = Timestamp.fromDate(new Date('2027-01-03'))
const round = (n: number, country: string, owners: string[]): [string, Round] => [
  String(n),
  {
    number: n,
    season: 2027,
    spinnerId: 'alice',
    turnIndex: 0,
    spunAt: at,
    deadline: at,
    country,
    rerolls: [],
    submissionStatus: Object.fromEntries(owners.map((o) => [o, { at, late: false }])),
    flipped: {},
    ratedBy: {},
    ratingsRevealed: false,
  },
]
const rating = (scores: Rating['scores']): Rating => ({ scores, categoriesSnapshot: [] })

const group: Group = {
  name: 'Test',
  timezone: 'Africa/Johannesburg',
  memberIds: ['alice', 'bob'],
  config: DEFAULT_CONFIG,
  state: { currentRoundId: '3', nextSpinnerId: 'bob', cycle: 1, playedThisCycle: [] },
}

function renderPage() {
  const wrap = (children: ReactNode) => (
    <MemoryRouter>
      <MemberContext value={{ user: { uid: 'alice' } as User, group }}>{children}</MemberContext>
    </MemoryRouter>
  )
  return render(wrap(<MapPage />))
}

describe('MapPage', () => {
  it('waits for the rounds', () => {
    state.data = undefined
    renderPage()
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
  })

  it('counts places with songs, not rounds with none', () => {
    state.data = {
      rounds: [round(1, 'FR', ['alice', 'bob']), round(2, 'JP', []), round(3, 'PE', ['bob'])],
      ratingsByRound: new Map([['1', [rating({ bob: { vibe: 4 } })]]]),
    }
    renderPage()
    expect(screen.getByRole('status')).toHaveTextContent(`2 of ${countries.length} places visited`)
    expect(screen.getByTestId('map')).toHaveTextContent('current PE, scored FR PE')
  })

  it('shows a key', () => {
    state.data = { rounds: [], ratingsByRound: new Map() }
    renderPage()
    const key = screen.getByRole('list', { name: 'Key' })
    expect(key).toHaveTextContent('1 to 5 stars')
    expect(key).toHaveTextContent('Played, not rated yet')
    expect(key).toHaveTextContent('This round')
    expect(key).toHaveTextContent('Not visited')
  })
})
