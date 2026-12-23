import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { countries } from '@/data/countries'
import { DEFAULT_CONFIG, type Route } from '@/domain'
import type { Group, Rating, Round } from '@/firebase/model'
import type { MapData } from '@/session/useMapData'
import { MemberContext } from '@/session/MemberContext'
import MapPage, { LEG_MS } from './MapPage'

const state = vi.hoisted(() => ({ data: undefined as MapData | undefined }))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useMapData', () => ({ useMapData: () => state.data }))
// The shapes themselves are WorldMap's business; here only what it's given matters.
vi.mock('./WorldMap', () => ({
  WorldMap: (props: {
    current: string | null
    scores?: Map<string, unknown>
    onSelect: (code: string) => void
    route?: Route
    legsShown?: number
    facing?: { code: string } | null
  }) => (
    <>
      <p data-testid="map">
        current {String(props.current)}, scored {[...(props.scores?.keys() ?? [])].join(' ')}
      </p>
      <p data-testid="route">
        {props.route
          ? `legs ${props.route.legs.length}, shown ${props.legsShown ?? 'all'}`
          : 'no route'}
      </p>
      <p data-testid="facing">{props.facing?.code ?? 'anywhere'}</p>
      <button onClick={() => props.onSelect('FR')}>France</button>
    </>
  ),
}))
// The panel is tested on its own.
vi.mock('./CountryPanel', () => ({
  CountryPanel: (props: { code: string; onClose: () => void }) => (
    <section aria-label="Panel">
      {props.code} <button onClick={props.onClose}>Close</button>
    </section>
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

  it('counts places and continents with songs, not rounds with none', () => {
    state.data = {
      rounds: [round(1, 'FR', ['alice', 'bob']), round(2, 'JP', []), round(3, 'PE', ['bob'])],
      ratingsByRound: new Map([['1', [rating({ bob: { vibe: 4 } })]]]),
    }
    renderPage()
    const total = countries.length
    const continents = new Set(countries.map((c) => c.continent)).size
    const counter = screen.getByRole('status')
    expect(counter).toHaveTextContent(`2 / ${total} · 2 / ${continents} continents`)
    expect(counter).toHaveTextContent(
      `2 of ${total} places visited, on 2 of ${continents} continents`,
    )
    expect(screen.getByTestId('map')).toHaveTextContent('current PE, scored FR PE')
  })

  it('opens the key from its chip, and closes it with Escape', async () => {
    state.data = { rounds: [], ratingsByRound: new Map() }
    renderPage()
    const chip = screen.getByRole('button', { name: 'Key' })
    expect(chip).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('list', { name: 'Key' })).not.toBeInTheDocument()
    await userEvent.click(chip)
    expect(chip).toHaveAttribute('aria-expanded', 'true')
    const key = screen.getByRole('list', { name: 'Key' })
    expect(key).toHaveTextContent('1 to 5 stars')
    expect(key).toHaveTextContent('Played, not rated yet')
    expect(key).toHaveTextContent('This round')
    expect(key).toHaveTextContent('Not visited')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('list', { name: 'Key' })).not.toBeInTheDocument()
    expect(chip).toHaveFocus()
  })

  it('opens a tapped place, and closes it on a second tap or Close', async () => {
    state.data = { rounds: [round(1, 'FR', ['alice'])], ratingsByRound: new Map() }
    renderPage()
    expect(screen.getByText('Tap a country to see its songs.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'France' }))
    expect(screen.getByRole('region', { name: 'Panel' })).toHaveTextContent('FR')
    expect(screen.getByTestId('facing')).toHaveTextContent('FR')
    await userEvent.click(screen.getByRole('button', { name: 'France' }))
    expect(screen.queryByRole('region', { name: 'Panel' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'France' }))
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('region', { name: 'Panel' })).not.toBeInTheDocument()
  })

  it('closes the place with Escape', async () => {
    state.data = { rounds: [round(1, 'FR', ['alice'])], ratingsByRound: new Map() }
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'France' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('region', { name: 'Panel' })).not.toBeInTheDocument()
    expect(screen.getByText('Tap a country to see its songs.')).toBeInTheDocument()
  })

  describe('route view', () => {
    const routeData = (): MapData => ({
      rounds: [round(1, 'FR', ['alice']), round(2, 'JP', ['bob']), round(3, 'PE', [])],
      ratingsByRound: new Map(),
    })
    const routeText = () => screen.getByTestId('route').textContent
    afterEach(() => {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    })

    it('switches between the ratings and the route', async () => {
      state.data = routeData()
      renderPage()
      expect(routeText()).toBe('no route')
      await userEvent.click(screen.getByRole('button', { name: 'Route' }))
      expect(screen.getByRole('button', { name: 'Route' })).toHaveAttribute('aria-pressed', 'true')
      // The current round (3, no songs yet) is the last stop.
      expect(routeText()).toBe('legs 2, shown all')
      expect(screen.getByRole('list', { name: 'Route' })).toHaveTextContent(
        'Round 3: 🇵🇪 Peru (this round)',
      )
      expect(screen.queryByRole('button', { name: 'Key' })).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Ratings' }))
      expect(routeText()).toBe('no route')
    })

    it('plays the route a leg at a time, then shows it all', () => {
      vi.useFakeTimers()
      state.data = routeData()
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Route' }))
      fireEvent.click(screen.getByRole('button', { name: '▶ Play route' }))
      expect(routeText()).toBe('legs 2, shown 0')
      act(() => vi.advanceTimersByTime(LEG_MS))
      expect(routeText()).toBe('legs 2, shown 1')
      act(() => vi.advanceTimersByTime(LEG_MS))
      expect(routeText()).toBe('legs 2, shown all')
      expect(screen.getByRole('button', { name: '▶ Play route' })).toBeInTheDocument()
    })

    it('turns the globe to each stop as the route plays', () => {
      vi.useFakeTimers()
      state.data = routeData()
      renderPage()
      const facing = () => screen.getByTestId('facing').textContent
      fireEvent.click(screen.getByRole('button', { name: 'Route' }))
      expect(facing()).toBe('anywhere')
      fireEvent.click(screen.getByRole('button', { name: '▶ Play route' }))
      expect(facing()).toBe('FR')
      act(() => vi.advanceTimersByTime(LEG_MS))
      expect(facing()).toBe('JP')
      act(() => vi.advanceTimersByTime(LEG_MS))
      expect(facing()).toBe('PE')
    })

    it('stops on request', () => {
      vi.useFakeTimers()
      state.data = routeData()
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Route' }))
      fireEvent.click(screen.getByRole('button', { name: '▶ Play route' }))
      fireEvent.click(screen.getByRole('button', { name: '■ Stop' }))
      expect(routeText()).toBe('legs 2, shown all')
    })

    it('has nothing to play before the first spin', async () => {
      state.data = { rounds: [], ratingsByRound: new Map() }
      renderPage()
      await userEvent.click(screen.getByRole('button', { name: 'Route' }))
      expect(screen.getByRole('button', { name: '▶ Play route' })).toBeDisabled()
      expect(screen.getByText('The route starts at the first spin.')).toBeInTheDocument()
    })

    it('shows the whole route without playing it when motion is reduced', async () => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query }))
      state.data = routeData()
      renderPage()
      await userEvent.click(screen.getByRole('button', { name: 'Route' }))
      expect(routeText()).toBe('legs 2, shown all')
      expect(screen.queryByRole('button', { name: /Play route/ })).not.toBeInTheDocument()
    })
  })
})
