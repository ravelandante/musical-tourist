import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timestamp } from 'firebase/firestore'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Round } from '@/firebase/model'
import { RevealControl } from './RevealControl'

const admin = vi.hoisted(() => {
  class AdminError extends Error {}
  return { AdminError, flipAllCards: vi.fn(), revealRatings: vi.fn() }
})
vi.mock('@/firebase/admin', () => admin)

const NAMES: Record<string, string> = { alice: 'Alice', bob: 'Bob', cara: 'Cara' }
const name = (uid: string) => NAMES[uid]
const status = { at: Timestamp.now(), late: false }

function makeRound(overrides: Partial<Round> = {}): Round {
  return {
    number: 1,
    season: 2027,
    spinnerId: 'alice',
    turnIndex: 0,
    spunAt: Timestamp.now(),
    deadline: Timestamp.now(),
    country: 'ZA',
    rerolls: [],
    submissionStatus: { alice: status, bob: status, cara: status },
    flipped: { bob: true },
    ratedBy: {},
    ratingsRevealed: false,
    ...overrides,
  } as Round
}

function renderControl(round: Round) {
  return render(
    <RevealControl
      uid="alice"
      roundId="1"
      round={round}
      memberIds={['alice', 'bob', 'cara']}
      name={name}
    />,
  )
}

describe('RevealControl', () => {
  beforeEach(() => {
    admin.flipAllCards.mockReset().mockResolvedValue([])
    admin.revealRatings.mockReset().mockResolvedValue(undefined)
  })

  it('asks before flipping, naming whose cards are face down', async () => {
    const user = userEvent.setup()
    renderControl(makeRound())
    expect(screen.queryByRole('button', { name: 'Reveal ratings now' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Flip all cards' }))
    expect(admin.flipAllCards).not.toHaveBeenCalled()
    expect(screen.getByRole('group', { name: 'Confirm flipping all cards' })).toHaveTextContent(
      'Flip all 2 cards left: Alice, Cara?',
    )

    await user.click(screen.getByRole('button', { name: 'Yes, flip them' }))
    expect(admin.flipAllCards).toHaveBeenCalledWith('alice', '1')
  })

  it('offers to reveal the ratings once every card is up, naming who has not rated', async () => {
    const user = userEvent.setup()
    renderControl(
      makeRound({ flipped: { alice: true, bob: true, cara: true }, ratedBy: { bob: true } }),
    )
    expect(screen.queryByRole('button', { name: 'Flip all cards' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reveal ratings now' }))
    expect(screen.getByRole('group', { name: 'Confirm revealing ratings' })).toHaveTextContent(
      'Still to rate: Alice, Cara.',
    )
    await user.click(screen.getByRole('button', { name: 'Yes, reveal the ratings' }))
    expect(admin.revealRatings).toHaveBeenCalledWith('alice', '1')
  })

  it('can be cancelled', async () => {
    const user = userEvent.setup()
    renderControl(makeRound())
    await user.click(screen.getByRole('button', { name: 'Flip all cards' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(admin.flipAllCards).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Flip all cards' })).toBeInTheDocument()
  })

  it("says why a change didn't save", async () => {
    admin.flipAllCards.mockRejectedValue(new admin.AdminError('This round has closed'))
    const user = userEvent.setup()
    renderControl(makeRound())
    await user.click(screen.getByRole('button', { name: 'Flip all cards' }))
    await user.click(screen.getByRole('button', { name: 'Yes, flip them' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This round has closed')
  })

  it('has nothing to offer once the cards are up and the ratings revealed, or with no songs', () => {
    const { container, rerender } = renderControl(
      makeRound({ flipped: { alice: true, bob: true, cara: true }, ratingsRevealed: true }),
    )
    expect(container).toBeEmptyDOMElement()
    rerender(
      <RevealControl
        uid="alice"
        roundId="1"
        round={makeRound({ submissionStatus: {}, flipped: {} })}
        memberIds={['alice', 'bob', 'cara']}
        name={name}
      />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
