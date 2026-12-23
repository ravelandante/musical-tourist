import { render, screen, within } from '@testing-library/react'
import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@/domain'
import type { Group, Round } from '@/firebase/model'
import { MemberContext } from '@/session/MemberContext'
import { Journal } from './Journal'
import { stampOf } from './transition'

const state = vi.hoisted(() => ({ rounds: undefined as [string, Round][] | undefined }))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useArchive', () => ({ useArchive: () => state.rounds }))

const group: Group = {
  name: 'Test',
  timezone: 'Africa/Johannesburg',
  memberIds: ['alice', 'bob'],
  config: DEFAULT_CONFIG,
  state: { currentRoundId: '4', nextSpinnerId: 'alice', cycle: 1, playedThisCycle: [] },
}

function round(number: number, season: number, country: string, date: string): Round {
  return {
    number,
    season,
    spinnerId: 'alice',
    turnIndex: 0,
    spunAt: Timestamp.fromDate(new Date(date)),
    deadline: Timestamp.fromDate(new Date(date)),
    country,
    rerolls: [],
    submissionStatus: {},
    flipped: {},
    ratedBy: {},
    ratingsRevealed: false,
  }
}

const renderJournal = () =>
  render(
    <MemoryRouter>
      <MemberContext value={{ user: { uid: 'alice' } as User, group }}>
        <Journal />
      </MemberContext>
    </MemoryRouter>,
  )

describe('Journal', () => {
  beforeEach(() => {
    state.rounds = undefined
  })

  it('shows loading, then says when there is nothing yet', () => {
    const { rerender } = renderJournal()
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    state.rounds = []
    rerender(
      <MemoryRouter>
        <MemberContext value={{ user: { uid: 'alice' } as User, group }}>
          <Journal />
        </MemberContext>
      </MemoryRouter>,
    )
    expect(screen.getByText(/No finished rounds yet/)).toBeInTheDocument()
  })

  it('groups the stamps by season, newest first, each linking to its round', () => {
    state.rounds = [
      ['3', round(3, 2028, 'PE', '2028-01-02T16:00:00Z')],
      ['2', round(2, 2027, 'FR', '2027-12-26T16:00:00Z')],
      ['1', round(1, 2027, 'ZA', '2027-01-03T16:00:00Z')],
    ]
    renderJournal()
    const seasons = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(seasons).toEqual(['2028', '2027'])

    const y2027 = screen.getByRole('region', { name: '2027' })
    const links = within(y2027).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/journal/2', '/journal/1'])
    expect(links[0]).toHaveAccessibleName(/^Round 2 · 🇫🇷 France/)
    expect(
      within(screen.getByRole('region', { name: '2028' })).getByRole('link'),
    ).toHaveAccessibleName(/^Round 3 · 🇵🇪 Peru/)
  })
  it("lets a round's stamp be found to grow into its ticket", () => {
    state.rounds = [
      ['2', round(2, 2027, 'FR', '2027-12-26T16:00:00Z')],
      ['1', round(1, 2027, 'ZA', '2027-01-03T16:00:00Z')],
    ]
    renderJournal()
    const stamp = document.querySelector(stampOf(1))
    expect(stamp?.closest('a')).toHaveAttribute('href', '/journal/1')
    expect(document.querySelectorAll(stampOf(1))).toHaveLength(1)
  })
})
