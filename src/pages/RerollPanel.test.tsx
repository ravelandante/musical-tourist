import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timestamp } from 'firebase/firestore'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG, type MemberSeason } from '@/domain'
import type { Round } from '@/firebase/model'
import { RerollPanel } from './RerollPanel'

const reroll = vi.hoisted(() => vi.fn())
const onRerolled = vi.fn()
const memberSeason = vi.hoisted(() => ({ current: null as MemberSeason | null }))
vi.mock('@/firebase/reroll', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/firebase/reroll')>()),
  reroll,
}))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useMemberSeason', () => ({ useMemberSeason: () => memberSeason.current }))

const SPUN_AT = new Date('2027-01-03T16:00:00Z')

function round(overrides: Partial<Round> = {}): Round {
  return {
    number: 1,
    season: 2027,
    spinnerId: 'alice',
    turnIndex: 0,
    spunAt: Timestamp.fromDate(SPUN_AT),
    deadline: Timestamp.fromDate(new Date('2027-01-10T14:00:00Z')),
    country: 'ZA',
    rerolls: [],
    submissionStatus: {},
    flipped: {},
    ratedBy: {},
    ratingsRevealed: false,
    ...overrides,
  }
}

const minutesAfterSpin = (m: number) => new Date(SPUN_AT.getTime() + m * 60 * 1000)

describe('RerollPanel', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(minutesAfterSpin(10))
    memberSeason.current = null
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('offers a re-roll with the count left', async () => {
    memberSeason.current = { rerollsUsed: 2, rejected: ['FR', 'DE'] }
    const result = { country: 'PE', slices: [] }
    reroll.mockResolvedValueOnce(result)
    render(
      <RerollPanel uid="alice" round={round()} config={DEFAULT_CONFIG} onRerolled={onRerolled} />,
    )
    expect(screen.getByText(/3 of 5 left this season/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Re-roll' }))
    expect(reroll).toHaveBeenCalledWith('alice')
    expect(onRerolled).toHaveBeenCalledWith(result)
  })

  it('is gone once the window has closed', () => {
    vi.setSystemTime(minutesAfterSpin(61))
    const { container } = render(
      <RerollPanel uid="alice" round={round()} config={DEFAULT_CONFIG} onRerolled={onRerolled} />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('explains when someone has already submitted', () => {
    const submitted = round({
      submissionStatus: { bob: { at: Timestamp.now(), late: false } },
    })
    render(
      <RerollPanel uid="alice" round={submitted} config={DEFAULT_CONFIG} onRerolled={onRerolled} />,
    )
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText(/already submitted/)).toBeInTheDocument()
  })

  it('explains when the season’s re-rolls are used up', () => {
    memberSeason.current = { rerollsUsed: 5, rejected: ['A', 'B', 'C', 'D', 'E'] }
    render(
      <RerollPanel uid="alice" round={round()} config={DEFAULT_CONFIG} onRerolled={onRerolled} />,
    )
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText(/used all 5 re-rolls/)).toBeInTheDocument()
  })

  it('shows an error if the re-roll fails', async () => {
    reroll.mockRejectedValueOnce(new Error('denied'))
    render(
      <RerollPanel uid="alice" round={round()} config={DEFAULT_CONFIG} onRerolled={onRerolled} />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Re-roll' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The re-roll failed')
  })
})
