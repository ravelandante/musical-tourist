import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timestamp } from 'firebase/firestore'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Rating, Round, Submission } from '@/firebase/model'
import type { MemberWithId } from '@/session/useMembers'
import type { RatingsState } from '@/session/useRatings'
import { ARM_MS, Postcards } from './Postcards'

const flipCard = vi.hoisted(() => vi.fn())
const saveRatings = vi.hoisted(() => vi.fn())
const songs = vi.hoisted(() => ({ current: new Map<string, Submission>() }))
const ratings = vi.hoisted(() => ({ current: { mine: null, all: null } as RatingsState }))
vi.mock('@/firebase/flip', () => ({ flipCard }))
vi.mock('@/firebase/submit', () => ({ fixLink: vi.fn(), SubmitError: Error }))
vi.mock('@/firebase/rate', () => ({ saveRatings }))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useFlippedSubmissions', () => ({
  useFlippedSubmissions: () => songs.current,
}))
vi.mock('@/session/useRatings', () => ({ useRatings: () => ratings.current }))

const at = Timestamp.now()
const cats = [
  { id: 'vibe', label: 'Vibe' },
  { id: 'replay', label: 'Replay' },
]
const ALL_FLIPPED = { alice: true, bob: true, cara: true } as const

function round(overrides: Partial<Round> = {}): Round {
  return {
    number: 1,
    season: 2027,
    spinnerId: 'alice',
    turnIndex: 0,
    spunAt: at,
    deadline: Timestamp.fromMillis(at.toMillis() - 60_000),
    country: 'ZA',
    rerolls: [],
    submissionStatus: {
      alice: { at, late: false },
      bob: { at, late: false },
      cara: { at, late: true },
    },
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

const song = (title: string): Submission => ({
  link: 'https://youtu.be/abc',
  title,
  artist: 'Miriam Makeba',
  notes: 'Sung in Xhosa',
  tags: ['mbaqanga', 'jazz'],
  year: 1967,
  foundHow: 'A record shop',
  edited: false,
  flippedAt: at,
})
const flippedSongs = () =>
  new Map([
    ['alice', song('Pata Pata')],
    ['bob', song('Qongqothwane')],
    ['cara', song('Malaika')],
  ])

const deck = (r: Round) => (
  <Postcards
    uid="alice"
    roundId="1"
    round={r}
    memberIds={['alice', 'bob', 'cara']}
    members={members}
    configCategories={cats}
  />
)
const renderDeck = (r = round()) => render(deck(r))

const postcard = (name: string) => screen.getByRole('article', { name: `${name}'s postcard` })
const star = (n: number, category: string, owner: string) =>
  within(screen.getByRole('group', { name: `Your stars for ${owner}'s song` })).getByRole('radio', {
    name: `${category}: ${n} star${n === 1 ? '' : 's'}`,
  })

beforeEach(() => {
  songs.current = new Map()
  ratings.current = { mine: null, all: null }
  flipCard.mockReset().mockResolvedValue(undefined)
  saveRatings.mockReset().mockResolvedValue(undefined)
})

describe('Postcards: face down', () => {
  afterEach(() => vi.useRealTimers())

  it('shows a face-down postcard for each member who submitted, in turn order', () => {
    renderDeck(
      round({ submissionStatus: { alice: { at, late: false }, cara: { at, late: true } } }),
    )
    expect(screen.getByRole('heading', { name: 'Postcards · 0 / 2 flipped' })).toBeInTheDocument()
    const cards = screen.getAllByRole('article')
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual([
      "Alice's postcard",
      "Cara's postcard",
    ])
    expect(within(cards[1]).getByText('Late · par avion')).toBeInTheDocument()
    expect(within(cards[0]).queryByText('Late · par avion')).not.toBeInTheDocument()
  })

  it('shows nothing until someone has submitted', () => {
    const { container } = renderDeck(round({ submissionStatus: {} }))
    expect(container).toBeEmptyDOMElement()
  })

  it('locks the postcards until the deadline, then opens them by itself', () => {
    vi.useFakeTimers()
    renderDeck(round({ deadline: Timestamp.fromMillis(Date.now() + 90_000) }))
    expect(screen.getByText(/^Cards can be flipped from /)).toBeInTheDocument()
    expect(within(postcard('Cara')).getByText('Checked in')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(89_000))
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(1_100))
    expect(screen.queryByText(/^Cards can be flipped from /)).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Flip/ })).toHaveLength(3)
  })

  it('flips on the second tap', async () => {
    renderDeck()
    await userEvent.click(
      within(postcard('Cara')).getByRole('button', { name: "Flip Cara's postcard" }),
    )
    expect(flipCard).not.toHaveBeenCalled()
    const again = within(postcard('Cara')).getByRole('button', {
      name: "Tap again to flip Cara's postcard",
    })
    expect(again).toHaveTextContent('Tap again to flip')

    await userEvent.click(again)
    expect(flipCard).toHaveBeenCalledWith('alice', '1', 'cara')
  })

  it('settles back if the second tap does not come', () => {
    vi.useFakeTimers()
    renderDeck()
    fireEvent.click(within(postcard('Cara')).getByRole('button'))
    expect(within(postcard('Cara')).getByRole('button')).toHaveTextContent('Tap again to flip')
    act(() => vi.advanceTimersByTime(ARM_MS))
    expect(within(postcard('Cara')).getByRole('button')).toHaveAccessibleName(
      "Flip Cara's postcard",
    )
    expect(flipCard).not.toHaveBeenCalled()
  })

  it('settles back when you move away', async () => {
    renderDeck()
    await userEvent.click(within(postcard('Cara')).getByRole('button'))
    await userEvent.click(within(postcard('Bob')).getByRole('button'))
    expect(within(postcard('Cara')).getByRole('button')).toHaveAccessibleName(
      "Flip Cara's postcard",
    )
    expect(within(postcard('Bob')).getByRole('button')).toHaveAccessibleName(
      "Tap again to flip Bob's postcard",
    )
  })

  it('says when a flip fails', async () => {
    flipCard.mockRejectedValue(new Error('This round has closed'))
    renderDeck()
    await userEvent.click(within(postcard('Alice')).getByRole('button'))
    await userEvent.click(within(postcard('Alice')).getByRole('button'))
    expect(await within(postcard('Alice')).findByRole('alert')).toHaveTextContent(
      'This round has closed',
    )
  })
})

describe('Postcards: face up', () => {
  it('shows the song on a flipped postcard', () => {
    songs.current = new Map([['alice', song('Pata Pata')]])
    renderDeck(round({ flipped: { alice: true } }))

    expect(screen.getByRole('heading', { name: 'Postcards · 1 / 3 flipped' })).toBeInTheDocument()
    const alice = postcard('Alice')
    expect(within(alice).queryByRole('button', { name: /flip/i })).not.toBeInTheDocument()
    expect(alice).toHaveTextContent('Pata Pata by Miriam Makeba (1967)')
    expect(within(alice).getByRole('link', { name: 'Open on YouTube ↗' })).toHaveAttribute(
      'href',
      'https://youtu.be/abc',
    )
    expect(alice).toHaveTextContent('Sung in Xhosa')
  })

  it('turns a postcard over on screen only when it flips while open', () => {
    songs.current = flippedSongs()
    const { rerender } = renderDeck(round({ flipped: { alice: true } }))
    expect(postcard('Alice')).not.toHaveAttribute('data-turning')

    rerender(deck(round({ flipped: { alice: true, cara: true } })))
    expect(postcard('Cara')).toHaveAttribute('data-turning', 'true')
    expect(postcard('Alice')).not.toHaveAttribute('data-turning')
  })

  it('asks for no stars until every postcard is face up', () => {
    songs.current = flippedSongs()
    renderDeck(round({ flipped: { alice: true, bob: true } }))
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your ratings' })).not.toBeInTheDocument()
  })
})

describe('Postcards: rating', () => {
  beforeEach(() => {
    songs.current = flippedSongs()
  })

  it("puts stars on everyone else's postcard, not your own", () => {
    renderDeck(round({ flipped: ALL_FLIPPED }))
    expect(screen.getByRole('heading', { name: 'Postcards · 0 / 3 rated' })).toBeInTheDocument()
    expect(within(postcard('Bob')).getByRole('group', { name: "Your stars for Bob's song" }))
    expect(within(postcard('Cara')).getByRole('group', { name: "Your stars for Cara's song" }))
    expect(within(postcard('Alice')).queryByRole('radio')).not.toBeInTheDocument()
    expect(postcard('Alice')).toHaveTextContent('Your song')
  })

  it('counts songs in the bar and saves once every song has every category', async () => {
    renderDeck(round({ flipped: ALL_FLIPPED }))
    const save = () =>
      within(screen.getByRole('region', { name: 'Your ratings' })).getByRole('button')
    expect(save()).toHaveTextContent('Save ratings · 0 of 2')
    expect(save()).toBeDisabled()

    await userEvent.click(star(4, 'Vibe', 'Bob'))
    await userEvent.click(star(2, 'Replay', 'Bob'))
    expect(save()).toHaveTextContent('Save ratings · 1 of 2')
    await userEvent.click(star(5, 'Vibe', 'Cara'))
    expect(save()).toBeDisabled()
    await userEvent.click(star(1, 'Replay', 'Cara'))
    expect(save()).toHaveTextContent('Save ratings · 2 of 2')
    await userEvent.click(save())

    expect(saveRatings).toHaveBeenCalledWith('1', 'alice', {
      bob: { vibe: 4, replay: 2 },
      cara: { vibe: 5, replay: 1 },
    })
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  })

  it('starts from your saved rating, in its own categories', async () => {
    ratings.current = {
      mine: {
        scores: { bob: { vibe: 3 }, cara: { vibe: 5 } },
        categoriesSnapshot: [{ id: 'vibe', label: 'Vibe' }],
      },
      all: null,
    }
    renderDeck(round({ flipped: ALL_FLIPPED, ratedBy: { alice: true } }))
    expect(star(3, 'Vibe', 'Bob')).toBeChecked()
    expect(screen.queryByRole('group', { name: 'Replay' })).not.toBeInTheDocument()
    await userEvent.click(star(1, 'Vibe', 'Bob'))
    await userEvent.click(screen.getByRole('button', { name: 'Update ratings · 2 of 2' }))
    expect(saveRatings).toHaveBeenCalledWith('1', 'alice', { bob: { vibe: 1 }, cara: { vibe: 5 } })
  })

  it('says who is still to rate while scores are hidden', () => {
    ratings.current = {
      mine: { scores: { bob: { vibe: 3 }, cara: { vibe: 5 } }, categoriesSnapshot: cats },
      all: null,
    }
    renderDeck(round({ flipped: ALL_FLIPPED, ratedBy: { alice: true } }))
    expect(screen.getByRole('heading', { name: 'Postcards · 1 / 3 rated' })).toBeInTheDocument()
    expect(screen.getByText(/Waiting for Bob and Cara\./)).toBeInTheDocument()
  })

  it('says when saving fails', async () => {
    saveRatings.mockRejectedValue(new Error('Rating opens once every card is flipped'))
    ratings.current = {
      mine: {
        scores: { bob: { vibe: 3, replay: 3 }, cara: { vibe: 3, replay: 3 } },
        categoriesSnapshot: cats,
      },
      all: null,
    }
    renderDeck(round({ flipped: ALL_FLIPPED, ratedBy: { alice: true } }))
    await userEvent.click(screen.getByRole('button', { name: 'Update ratings · 2 of 2' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Rating opens once every card')
  })

  it('has nothing to rate for the only submitter', () => {
    renderDeck(
      round({ submissionStatus: { alice: { at, late: false } }, flipped: { alice: true } }),
    )
    expect(screen.getByText('There are no other songs to rate.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your ratings' })).not.toBeInTheDocument()
  })
})

describe('Postcards: revealed', () => {
  const rating = (scores: Rating['scores']): Rating => ({ scores, categoriesSnapshot: cats })
  const revealed = round({ flipped: ALL_FLIPPED, ratedBy: ALL_FLIPPED, ratingsRevealed: true })

  beforeEach(() => {
    songs.current = flippedSongs()
    const mine = rating({ bob: { vibe: 5, replay: 3 }, cara: { vibe: 2, replay: 2 } })
    ratings.current = {
      mine,
      all: new Map([
        ['alice', mine],
        ['bob', rating({ alice: { vibe: 3, replay: 3 }, cara: { vibe: 4, replay: 4 } })],
        ['cara', rating({ alice: { vibe: 3, replay: 3 }, bob: { vibe: 5, replay: 5 } })],
      ]),
    }
  })

  it("shows each postcard's score and who gave what", () => {
    renderDeck(revealed)
    const cara = postcard('Cara')
    expect(cara).toHaveTextContent('3.0 ★ · Vibe 3.0 · Replay 3.0')
    expect(
      within(cara)
        .getAllByRole('row', { hidden: true })
        .map((r) => r.textContent),
    ).toEqual(['FromVibeReplay', 'Alice22', 'Bob44'])
    expect(postcard('Bob')).toHaveTextContent('4.5 ★')
    expect(postcard('Alice')).toHaveTextContent('3.0 ★')
  })

  it('stamps the best find', () => {
    renderDeck(revealed)
    expect(within(postcard('Bob')).getByText('Best find')).toBeInTheDocument()
    expect(within(postcard('Alice')).queryByText('Best find')).not.toBeInTheDocument()
    expect(within(postcard('Cara')).queryByText('Best find')).not.toBeInTheDocument()
  })

  it('folds your stars away, and lets you change them', async () => {
    renderDeck(revealed)
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Change your ratings' }))
    expect(star(5, 'Vibe', 'Bob')).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('still asks for your stars if the ratings came out before you rated', () => {
    ratings.current = { ...ratings.current, mine: null }
    renderDeck(round({ flipped: ALL_FLIPPED, ratedBy: { bob: true }, ratingsRevealed: true }))
    expect(screen.getByRole('group', { name: "Your stars for Bob's song" })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save ratings · 0 of 2' })).toBeDisabled()
  })
})

describe('Postcards: a closed round', () => {
  const closedDeck = (r: Round) =>
    render(
      <Postcards
        uid="alice"
        roundId="1"
        round={r}
        memberIds={['alice', 'bob', 'cara']}
        members={members}
        configCategories={cats}
        closed
      />,
    )

  it('shows every postcard face up with its scores, and no way to rate', () => {
    songs.current = flippedSongs()
    ratings.current = {
      mine: null,
      all: new Map<string, Rating>([
        [
          'bob',
          {
            scores: { alice: { vibe: 4, replay: 5 }, cara: { vibe: 2, replay: 3 } },
            categoriesSnapshot: cats,
          },
        ],
      ]),
    }
    // Bob's card was never flipped, and the ratings were never revealed: it's closed anyway.
    closedDeck(round({ flipped: { alice: true, cara: true } }))
    expect(screen.getByRole('heading', { name: 'Postcards' })).toBeInTheDocument()
    expect(within(postcard('Bob')).getByText('Qongqothwane')).toBeInTheDocument()
    expect(within(postcard('Alice')).getByText(/4\.5 ★/)).toBeInTheDocument()
    expect(within(postcard('Alice')).getByText('Best find')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your ratings' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Flip/ })).not.toBeInTheDocument()
  })
})

describe('Postcards: fixing a link', () => {
  const deckWith = (closed: boolean) => (
    <Postcards
      uid="alice"
      roundId="1"
      round={round({ flipped: ALL_FLIPPED })}
      memberIds={['alice', 'bob', 'cara']}
      members={members}
      configCategories={cats}
      closed={closed}
    />
  )

  it.each([false, true])('offers it on your own postcard only (past round: %s)', (closed) => {
    songs.current = flippedSongs()
    render(deckWith(closed))
    expect(screen.getAllByRole('button', { name: 'Fix the link' })).toHaveLength(1)
    expect(
      within(postcard('Alice')).getByRole('button', { name: 'Fix the link' }),
    ).toBeInTheDocument()
  })

  it('marks a song whose link was fixed', () => {
    songs.current = flippedSongs().set('bob', { ...song('Qongqothwane'), edited: true })
    render(deckWith(false))
    expect(within(postcard('Bob')).getByText('Link edited')).toBeInTheDocument()
    expect(within(postcard('Alice')).queryByText('Link edited')).not.toBeInTheDocument()
  })
})
