import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timestamp } from 'firebase/firestore'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Round } from '@/firebase/model'
import { countryLabel } from './format'
import { VoidControl } from './VoidControl'

const admin = vi.hoisted(() => {
  class AdminError extends Error {}
  return {
    AdminError,
    voidSpin: vi.fn(),
    VOID_PROBLEMS: {
      'no-round': 'There is no spin to void',
      'new-cycle': "This spin started a new cycle of the pool, so it can't be voided",
    },
  }
})
vi.mock('@/firebase/admin', () => admin)

const NAMES: Record<string, string> = { alice: 'Alice', bob: 'Bob' }
const name = (uid: string) => NAMES[uid]
const status = { at: Timestamp.now(), late: false }

const round = {
  number: 5,
  season: 2027,
  spinnerId: 'bob',
  turnIndex: 1,
  spunAt: Timestamp.now(),
  deadline: Timestamp.now(),
  country: 'PE',
  rerolls: [],
  submissionStatus: { alice: status, bob: status },
  flipped: {},
  ratedBy: { alice: true },
  ratingsRevealed: false,
} as unknown as Round

const state = {
  currentRoundId: '5',
  nextSpinnerId: 'alice',
  cycle: 1,
  playedThisCycle: ['FR', 'PE'],
}

function renderControl(s = state, r = round) {
  return render(<VoidControl uid="alice" roundId="5" round={r} state={s} name={name} />)
}

describe('VoidControl', () => {
  beforeEach(() => {
    admin.voidSpin.mockReset().mockResolvedValue(undefined)
  })

  it('asks before voiding, spelling out what goes and who spins again', async () => {
    const user = userEvent.setup()
    renderControl()
    await user.click(screen.getByRole('button', { name: 'Void this spin' }))
    expect(admin.voidSpin).not.toHaveBeenCalled()
    const confirm = screen.getByRole('group', { name: 'Confirm voiding the spin' })
    expect(confirm).toHaveTextContent(
      `Void round 5’s spin of ${countryLabel('PE')}? This deletes the round, with its 2 songs, 1 rating and log.`,
    )
    expect(confirm).toHaveTextContent('Bob spins again')
    expect(confirm).toHaveTextContent('Until the next spin, round 4 is current again.')

    await user.click(screen.getByRole('button', { name: 'Yes, void the spin' }))
    expect(admin.voidSpin).toHaveBeenCalledWith('alice', '5')
  })

  it('can be cancelled', async () => {
    const user = userEvent.setup()
    renderControl()
    await user.click(screen.getByRole('button', { name: 'Void this spin' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(admin.voidSpin).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Void this spin' })).toBeInTheDocument()
  })

  it('says why a void did not save', async () => {
    admin.voidSpin.mockRejectedValue(new admin.AdminError('This round has closed'))
    const user = userEvent.setup()
    renderControl()
    await user.click(screen.getByRole('button', { name: 'Void this spin' }))
    await user.click(screen.getByRole('button', { name: 'Yes, void the spin' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This round has closed')
  })

  it('explains, instead of offering, when the spin started a new cycle', () => {
    renderControl({ ...state, cycle: 2, playedThisCycle: ['PE'] })
    expect(screen.queryByRole('button', { name: 'Void this spin' })).not.toBeInTheDocument()
    expect(screen.getByText(/started a new cycle/)).toBeInTheDocument()
  })
})
