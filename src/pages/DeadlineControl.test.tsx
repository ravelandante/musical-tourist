import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timestamp } from 'firebase/firestore'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Round } from '@/firebase/model'
import { DeadlineControl } from './DeadlineControl'

const changeDeadline = vi.hoisted(() => vi.fn())
vi.mock('@/firebase/admin', async () => {
  const actual = await vi.importActual<typeof import('@/firebase/admin')>('@/firebase/admin')
  return { ...actual, changeDeadline }
})
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))

const TZ = 'Africa/Johannesburg'
const NAMES: Record<string, string> = { alice: 'Alice', bob: 'Bob' }
const ts = (iso: string) => Timestamp.fromDate(new Date(iso))

const round: Round = {
  number: 1,
  season: 2027,
  spinnerId: 'alice',
  turnIndex: 0,
  spunAt: ts('2027-01-03T14:00:00Z'),
  // Sun 10 Jan 16:00 SAST
  deadline: ts('2027-01-10T14:00:00Z'),
  country: 'FR',
  rerolls: [],
  submissionStatus: {
    alice: { at: ts('2027-01-08T10:00:00Z'), late: false },
    bob: { at: ts('2027-01-11T08:00:00Z'), late: true },
  },
  flipped: {},
  ratedBy: {},
  ratingsRevealed: false,
}

function renderControl() {
  return render(
    <DeadlineControl uid="alice" roundId="1" round={round} tz={TZ} name={(u) => NAMES[u]} />,
  )
}

describe('DeadlineControl', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-11T10:00:00Z') })
    changeDeadline.mockReset()
    changeDeadline.mockResolvedValue({})
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('starts at the current deadline, in group time', () => {
    renderControl()
    expect(screen.getByLabelText('Date')).toHaveValue('2027-01-10')
    expect(screen.getByLabelText('Time')).toHaveValue('16:00')
  })

  it("shows whose songs change status, then saves the group time's instant", async () => {
    const user = userEvent.setup()
    renderControl()
    await user.clear(screen.getByLabelText('Date'))
    await user.type(screen.getByLabelText('Date'), '2027-01-11')
    await user.clear(screen.getByLabelText('Time'))
    await user.type(screen.getByLabelText('Time'), '12:00')
    await user.click(screen.getByRole('button', { name: 'Change deadline' }))

    const confirm = screen.getByRole('group', { name: 'Confirm new deadline' })
    expect(confirm).toHaveTextContent('Bob’s song becomes on time')
    expect(confirm).not.toHaveTextContent('Alice')
    expect(changeDeadline).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Yes, move the deadline' }))
    // 12:00 SAST is 10:00 UTC.
    expect(changeDeadline).toHaveBeenCalledWith('alice', '1', new Date('2027-01-11T10:00:00Z'))
  })

  it('fills in now', async () => {
    const user = userEvent.setup()
    renderControl()
    await user.click(screen.getByRole('button', { name: 'Now' }))
    expect(screen.getByLabelText('Date')).toHaveValue('2027-01-11')
    expect(screen.getByLabelText('Time')).toHaveValue('12:00')
  })

  it('refuses a time before the spin, or one it already has', async () => {
    const user = userEvent.setup()
    renderControl()
    await user.click(screen.getByRole('button', { name: 'Change deadline' }))
    expect(screen.getByRole('alert')).toHaveTextContent("That's the deadline already")

    await user.clear(screen.getByLabelText('Date'))
    await user.type(screen.getByLabelText('Date'), '2027-01-02')
    await user.click(screen.getByRole('button', { name: 'Change deadline' }))
    expect(screen.getByRole('alert')).toHaveTextContent("can't be before the spin")
    expect(screen.queryByRole('group', { name: 'Confirm new deadline' })).not.toBeInTheDocument()
  })

  it('says when the change did not save', async () => {
    changeDeadline.mockRejectedValue(new Error('denied'))
    const user = userEvent.setup()
    renderControl()
    await user.click(screen.getByRole('button', { name: 'Now' }))
    await user.click(screen.getByRole('button', { name: 'Change deadline' }))
    await user.click(screen.getByRole('button', { name: 'Yes, move the deadline' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("That didn't save.")
  })
})
