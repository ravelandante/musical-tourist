import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG, songKey, type Song, type StatsRound } from '@/domain'
import type { Group, Rating } from '@/firebase/model'
import { MemberContext } from '@/session/MemberContext'
import type { MemberWithId } from '@/session/useMembers'
import type { StatsData } from '@/session/useStatsData'
import { Stats } from './Stats'

const state = vi.hoisted(() => ({ data: undefined as StatsData | undefined }))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useStatsData', () => ({ useStatsData: () => state.data }))

const member = (uid: string, displayName: string): [string, MemberWithId] => [
  uid,
  { uid, displayName, colour: '#123456', joinedAt: Timestamp.fromDate(new Date('2026-12-01')) },
]
const members = new Map([member('alice', 'Alice'), member('bob', 'Bob')])
vi.mock('@/session/useMembers', () => ({ useMembers: () => members }))

const SEASON = new Date().getFullYear()

const group: Group = {
  name: 'Test',
  timezone: 'UTC',
  memberIds: ['alice', 'bob'],
  config: DEFAULT_CONFIG,
  state: { currentRoundId: '3', nextSpinnerId: 'alice', cycle: 1, playedThisCycle: [] },
}

function round(number: number, country: string, overrides: Partial<StatsRound> = {}): StatsRound {
  return {
    id: String(number),
    number,
    season: SEASON,
    country,
    spinnerId: 'alice',
    spunAt: new Date(`${SEASON}-01-0${number}T16:00:00Z`),
    rerolls: [],
    submissionStatus: { alice: { late: false }, bob: { late: false } },
    ...overrides,
  }
}

const CATS = [{ id: 'vibe', label: 'Vibe' }]
const rating = (scores: Rating['scores']): Rating => ({ scores, categoriesSnapshot: CATS })
const song = (title: string, overrides: Partial<Song> = {}): Song => ({
  link: 'https://example.com',
  title,
  artist: 'Someone',
  notes: '',
  tags: [],
  year: null,
  foundHow: '',
  ...overrides,
})

function data(rounds: StatsRound[]): StatsData {
  return {
    raw: [],
    rounds,
    ratingsByRound: new Map([
      ['1', [rating({ bob: { vibe: 3 } }), rating({ alice: { vibe: 5 } })]],
      ['2', [rating({ bob: { vibe: 4 } }), rating({ alice: { vibe: 2 } })]],
    ]),
    songs: new Map([
      [songKey('1', 'alice'), song('Ça plane pour moi', { tags: ['Punk'], year: 1977 })],
      [songKey('1', 'bob'), song('La Javanaise', { tags: ['chanson', 'punk'], year: 1963 })],
      [songKey('2', 'bob'), song('Plastic Love', { year: 1984 })],
    ]),
  }
}

function renderStats(config = DEFAULT_CONFIG) {
  return render(
    <MemoryRouter>
      <MemberContext value={{ user: { uid: 'alice' } as User, group: { ...group, config } }}>
        <Stats />
      </MemberContext>
    </MemoryRouter>,
  )
}

const section = (name: string) => screen.getByRole('region', { name })

beforeEach(() => {
  state.data = data([
    round(1, 'FR', { spinnerId: 'alice', rerolls: ['DE', 'IT'] }),
    round(2, 'JP', {
      spinnerId: 'bob',
      submissionStatus: { alice: { late: true }, bob: { late: false } },
    }),
    round(3, 'PE', { spinnerId: 'alice', submissionStatus: {} }),
  ])
})

describe('Stats', () => {
  it('waits for the rounds', () => {
    state.data = undefined
    renderStats()
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
  })

  it('labels the filter with the season', () => {
    renderStats()
    const period = screen.getByRole('group', { name: 'Period' })
    expect(within(period).getByRole('button', { name: String(SEASON) })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('leads with the headline figures', () => {
    renderStats()
    const hero = screen.getByText('Places').closest('dl')!
    expect(hero).toHaveAccessibleName('Headline figures')
    expect(hero).toHaveTextContent(/Places2 \/ \d+/)
    expect(hero).toHaveTextContent(/Continents2 \/ \d+/)
    expect(hero).toHaveTextContent('Rounds3')
    expect(hero).toHaveTextContent('Songs4')
    expect(hero).toHaveTextContent('Top song5.0 ★ Ça plane pour moi · 🇫🇷')
  })

  it('puts one card per section in order', () => {
    renderStats()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Top 5',
      'Head to head',
      'Coverage',
      'Discovery',
      'Reliability',
    ])
  })

  it('shows coverage by continent', () => {
    renderStats()
    const coverage = section('Coverage')
    expect(coverage).toHaveTextContent(/^Coverage2 \/ \d+ places/)
    expect(within(coverage).getByRole('progressbar', { name: 'Europe' })).toHaveAttribute(
      'value',
      '1',
    )
  })

  it('ranks members by what they received', () => {
    renderStats()
    const rows = within(section('Head to head')).getAllByRole('row')
    expect(rows[0]).toHaveTextContent('MemberAverageVibeWins')
    expect(rows[1]).toHaveTextContent('Alice3.5 ★3.5 ★1')
    expect(rows[2]).toHaveTextContent('Bob3.5 ★3.5 ★1')
    expect(section('Head to head')).toHaveTextContent(
      'Alice: 5.0 ★ Ça plane pour moi – Someone · 🇫🇷 France · round 1 · Alice',
    )
    expect(section('Head to head')).toHaveTextContent('Bob: 4.0 ★ Plastic Love')
  })

  it('gives a renamed category its current name, with its old scores', () => {
    renderStats({ ...DEFAULT_CONFIG, ratingCategories: [{ id: 'vibe', label: 'Mood' }] })
    const rows = within(section('Head to head')).getAllByRole('row')
    expect(rows[0]).toHaveTextContent('MemberAverageMoodWins')
    expect(rows[1]).toHaveTextContent('Alice3.5 ★3.5 ★1')
  })

  it("counts reliability over closed rounds, with re-rolls out of the season's limit", () => {
    renderStats()
    const rows = within(section('Reliability')).getAllByRole('row')
    expect(rows[1]).toHaveTextContent('Alice1102/5')
    expect(rows[2]).toHaveTextContent('Bob2000/5')
  })

  it('shows tags, decades and the oldest and newest finds', () => {
    renderStats()
    const d = section('Discovery')
    expect(d).toHaveTextContent('punk ×2')
    expect(d).toHaveTextContent('chanson ×1')
    expect(within(d).getByRole('progressbar', { name: '1960s' })).toBeInTheDocument()
    expect(d).toHaveTextContent('Oldest find1963: La Javanaise')
    expect(d).toHaveTextContent('Newest find1984: Plastic Love')
  })

  it('lists the top songs', () => {
    renderStats()
    const items = within(section('Top 5')).getAllByRole('listitem')
    expect(items.map((li) => li.textContent?.slice(0, 5))).toEqual([
      '5.0 ★',
      '4.0 ★',
      '3.0 ★',
      '2.0 ★',
    ])
  })

  it('switches between this season and all time', async () => {
    state.data = data([round(1, 'FR', { season: SEASON - 1 })])
    renderStats()
    expect(screen.getByText('No rounds this season yet.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'All time' }))
    expect(section('Coverage')).toHaveTextContent('1 /')
    // All time has no limit to show re-rolls against.
    expect(within(section('Reliability')).getAllByRole('row')[1]).toHaveTextContent('Alice1000')
  })
})
