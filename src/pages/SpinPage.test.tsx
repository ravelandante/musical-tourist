import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@/domain'
import type { Group, Round } from '@/firebase/model'
import type { SpinResult } from '@/firebase/spin'
import { MemberContext } from '@/session/MemberContext'
import { SpinPage } from './SpinPage'

const state = vi.hoisted(() => ({ round: undefined as Round | null | undefined, spin: vi.fn() }))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/firebase/spin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/firebase/spin')>()),
  spin: state.spin,
}))
vi.mock('@/session/useRound', () => ({
  useRound: (id: string | null) => (id === null ? null : state.round),
}))
vi.mock('@/session/useNow', () => ({ useNow: () => new Date('2027-01-10T15:00:00Z') }))
vi.mock('@/session/useMembers', () => ({
  useMembers: () => new Map([['ann', { uid: 'ann', displayName: 'Ann', colour: '#123456' }]]),
}))
vi.mock('@/session/useMemberSeason', () => ({ useMemberSeason: () => null }))

const at = Timestamp.now()
const done: Round = {
  number: 2,
  season: 2027,
  spinnerId: 'ann',
  turnIndex: 0,
  spunAt: Timestamp.fromDate(new Date('2027-01-03T16:00:00Z')),
  deadline: Timestamp.fromDate(new Date('2027-01-10T14:00:00Z')),
  country: 'PE',
  rerolls: [],
  submissionStatus: { ann: { at, late: false }, bob: { at, late: false } },
  flipped: { ann: true, bob: true },
  ratedBy: { ann: true, bob: true },
  ratingsRevealed: false,
}

const group = (currentRoundId: string | null, nextSpinnerId = 'bob'): Group => ({
  name: 'Test',
  timezone: 'Africa/Johannesburg',
  memberIds: ['ann', 'bob'],
  adminIds: [],
  config: DEFAULT_CONFIG,
  state: { currentRoundId, nextSpinnerId, cycle: 1, playedThisCycle: [] },
})

const page = (g: Group) => (
  <MemoryRouter initialEntries={['/spin']}>
    <MemberContext value={{ user: { uid: 'bob' } as User, group: g }}>
      <Routes>
        <Route path="/spin" element={<SpinPage />} />
        <Route path="/" element={<p>The round</p>} />
      </Routes>
    </MemberContext>
  </MemoryRouter>
)

describe('SpinPage', () => {
  beforeEach(() => {
    state.round = done
    state.spin.mockReset()
  })

  it('offers the wheel to the next spinner, with a way back', () => {
    render(page(group('2')))
    expect(screen.getByRole('heading', { name: 'Your turn to spin' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Spin wheel' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to the postcards/ })).toBeInTheDocument()
    expect(screen.queryByText(/Still to rate/)).not.toBeInTheDocument()
  })

  it('works for the first spin of all', () => {
    render(page(group(null)))
    expect(screen.getByRole('button', { name: 'Spin' })).toBeInTheDocument()
  })

  it('warns who is still to rate, without blocking the spin', () => {
    state.round = { ...done, ratedBy: { bob: true } }
    const { rerender } = render(page(group('2')))
    expect(screen.getByText(/Still to rate: Ann\./)).toBeInTheDocument()
    state.round = { ...done, ratedBy: {} }
    rerender(page(group('2')))
    expect(screen.getByText(/Still to rate: you and Ann\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Spin' })).toBeEnabled()
  })

  it('waits for the round to load before deciding', () => {
    state.round = undefined
    render(page(group('2')))
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
  })

  it("sends you back when it isn't your turn, or a card is still face down", () => {
    const { unmount } = render(page(group('2', 'ann')))
    expect(screen.getByText('The round')).toBeInTheDocument()
    unmount()
    state.round = { ...done, flipped: { ann: true } }
    render(page(group('2')))
    expect(screen.getByText('The round')).toBeInTheDocument()
  })

  it('stays for the landing when the new round arrives before the spin returns', async () => {
    let resolve!: (r: SpinResult) => void
    state.spin.mockReturnValue(new Promise<SpinResult>((r) => (resolve = r)))
    const { rerender } = render(page(group('2')))
    await userEvent.click(screen.getByRole('button', { name: 'Spin' }))

    state.round = undefined
    rerender(page(group('3', 'ann')))
    expect(screen.queryByText('The round')).not.toBeInTheDocument()

    const slices = [{ code: 'MN', continent: 'Asia' as const, greyed: false }]
    await act(async () => resolve({ roundId: '3', country: 'MN', slices }))
    expect(screen.getByRole('dialog', { name: 'Spinning…' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.getByText('The round')).toBeInTheDocument()
  })

  it('stays put after a failed spin, ready to try again', async () => {
    state.spin.mockRejectedValue(new Error('denied'))
    render(page(group('2')))
    await userEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The spin failed')
    expect(screen.getByRole('button', { name: 'Spin' })).toBeEnabled()
  })
})
