import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timestamp } from 'firebase/firestore'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Round, Submission } from '@/firebase/model'
import type { MemberWithId } from '@/session/useMembers'
import { RevealPanel } from './RevealPanel'

const flipCard = vi.hoisted(() => vi.fn())
const songs = vi.hoisted(() => ({ current: new Map<string, Submission>() }))
vi.mock('@/firebase/flip', () => ({ flipCard }))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useFlippedSubmissions', () => ({
  useFlippedSubmissions: () => songs.current,
}))

const at = Timestamp.now()

function round(overrides: Partial<Round> = {}): Round {
  return {
    number: 1,
    season: 2027,
    spinnerId: 'alice',
    turnIndex: 0,
    spunAt: Timestamp.fromDate(new Date('2027-01-03T16:00:00Z')),
    deadline: Timestamp.fromDate(new Date('2027-01-10T14:00:00Z')),
    country: 'ZA',
    rerolls: [],
    submissionStatus: { alice: { at, late: false }, cara: { at, late: true } },
    flipped: {},
    ratedBy: {},
    ratingsRevealed: false,
    ...overrides,
  }
}

const member = (uid: string, displayName: string): [string, MemberWithId] => [
  uid,
  { uid, displayName, colour: '#123456', joinedAt: null },
]
const members = new Map([member('alice', 'Alice'), member('bob', 'Bob'), member('cara', 'Cara')])

const SONG: Submission = {
  link: 'https://youtu.be/abc',
  title: 'Pata Pata',
  artist: 'Miriam Makeba',
  notes: 'Sung in Xhosa',
  tags: ['mbaqanga', 'jazz'],
  year: 1967,
  foundHow: 'A record shop',
  edited: false,
  flippedAt: at,
}

const panel = (r: Round) => (
  <RevealPanel
    uid="alice"
    roundId="1"
    round={r}
    memberIds={['alice', 'bob', 'cara']}
    members={members}
  />
)
const renderPanel = (r = round()) => render(panel(r))

describe('RevealPanel', () => {
  beforeEach(() => {
    songs.current = new Map()
    flipCard.mockReset().mockResolvedValue(undefined)
  })

  it('shows a face-down card for each member who submitted, in turn order', () => {
    renderPanel()
    expect(screen.getByRole('heading', { name: 'Reveal: 0 / 2 flipped' })).toBeInTheDocument()
    const cards = screen.getAllByRole('article')
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual(["Alice's card", "Cara's card"])
    expect(within(cards[1]).getByText('⏰ late')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Flip' })).toHaveLength(2)
  })

  it('shows nothing until someone has submitted', () => {
    const { container } = renderPanel(round({ submissionStatus: {} }))
    expect(container).toBeEmptyDOMElement()
  })

  it('asks before flipping, then flips', async () => {
    renderPanel()
    const cara = screen.getByRole('article', { name: "Cara's card" })
    await userEvent.click(within(cara).getByRole('button', { name: 'Flip' }))
    expect(within(cara).getByText("Flip Cara's card? This can't be undone.")).toBeInTheDocument()
    expect(flipCard).not.toHaveBeenCalled()

    await userEvent.click(within(cara).getByRole('button', { name: 'Flip it' }))
    expect(flipCard).toHaveBeenCalledWith('alice', '1', 'cara')
  })

  it('can back out of a flip', async () => {
    renderPanel()
    const cara = screen.getByRole('article', { name: "Cara's card" })
    await userEvent.click(within(cara).getByRole('button', { name: 'Flip' }))
    await userEvent.click(within(cara).getByRole('button', { name: 'Cancel' }))
    expect(within(cara).getByRole('button', { name: 'Flip' })).toBeInTheDocument()
    expect(flipCard).not.toHaveBeenCalled()
  })

  it('shows the song on a flipped card', () => {
    songs.current = new Map([['alice', SONG]])
    renderPanel(round({ flipped: { alice: true } }))

    expect(screen.getByRole('heading', { name: 'Reveal: 1 / 2 flipped' })).toBeInTheDocument()
    const alice = screen.getByRole('article', { name: "Alice's card" })
    expect(within(alice).queryByRole('button')).not.toBeInTheDocument()
    expect(alice).toHaveTextContent('Pata Pata by Miriam Makeba (1967)')
    expect(within(alice).getByRole('link', { name: 'Open on YouTube ↗' })).toHaveAttribute(
      'href',
      'https://youtu.be/abc',
    )
    expect(alice).toHaveTextContent('Sung in Xhosa')
    expect(alice).toHaveTextContent('mbaqanga · jazz')
    expect(alice).toHaveTextContent('Found via: A record shop')
  })

  it('turns a card over on screen only when it flips while open', () => {
    songs.current = new Map([['alice', SONG]])
    const { rerender } = renderPanel(round({ flipped: { alice: true } }))
    const alice = screen.getByRole('article', { name: "Alice's card" })
    expect(alice).not.toHaveAttribute('data-turning')

    songs.current = new Map([
      ['alice', SONG],
      ['cara', SONG],
    ])
    rerender(panel(round({ flipped: { alice: true, cara: true } })))
    expect(screen.getByRole('article', { name: "Cara's card" })).toHaveAttribute(
      'data-turning',
      'true',
    )
    expect(alice).not.toHaveAttribute('data-turning')
  })

  it('says when a flip fails', async () => {
    flipCard.mockRejectedValue(new Error('This round has closed'))
    renderPanel()
    const alice = screen.getByRole('article', { name: "Alice's card" })
    await userEvent.click(within(alice).getByRole('button', { name: 'Flip' }))
    await userEvent.click(within(alice).getByRole('button', { name: 'Flip it' }))
    expect(await within(alice).findByRole('alert')).toHaveTextContent('This round has closed')
  })
})
