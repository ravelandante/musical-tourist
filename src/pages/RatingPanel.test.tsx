import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timestamp } from 'firebase/firestore'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Rating, Round } from '@/firebase/model'
import type { RatingsState } from '@/session/useRatings'
import type { MemberWithId } from '@/session/useMembers'
import { RatingPanel } from './RatingPanel'

const saveRatings = vi.hoisted(() => vi.fn())
const ratings = vi.hoisted(() => ({ current: { mine: null, all: null } as RatingsState }))
vi.mock('@/firebase/rate', () => ({ saveRatings }))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useRatings', () => ({ useRatings: () => ratings.current }))

const at = Timestamp.now()
const cats = [
  { id: 'vibe', label: 'Vibe' },
  { id: 'replay', label: 'Replay' },
]

function round(overrides: Partial<Round> = {}): Round {
  return {
    number: 1,
    season: 2027,
    spinnerId: 'alice',
    turnIndex: 0,
    spunAt: at,
    deadline: at,
    country: 'ZA',
    rerolls: [],
    submissionStatus: {
      alice: { at, late: false },
      bob: { at, late: false },
      cara: { at, late: true },
    },
    flipped: { alice: true, bob: true, cara: true },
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

const renderPanel = (r = round(), isCurrentRound = true) =>
  render(
    <RatingPanel
      uid="alice"
      roundId="1"
      round={r}
      isCurrentRound={isCurrentRound}
      memberIds={['alice', 'bob', 'cara']}
      members={members}
      configCategories={cats}
    />,
  )

const star = (n: number, category: string, song: string) =>
  within(screen.getByRole('group', { name: `${song}'s song` })).getByRole('radio', {
    name: `${category}: ${n} star${n === 1 ? '' : 's'}`,
  })

describe('RatingPanel', () => {
  beforeEach(() => {
    ratings.current = { mine: null, all: null }
    saveRatings.mockReset().mockResolvedValue(undefined)
  })

  it('stays hidden until every card is flipped', () => {
    const { container } = renderPanel(round({ flipped: { alice: true, bob: true } }))
    expect(container).toBeEmptyDOMElement()
  })

  it("asks for stars on everyone else's song, not your own", () => {
    renderPanel()
    expect(screen.getByRole('heading', { name: 'Ratings: 0 / 3 rated' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: "Bob's song" })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: "Cara's song" })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: "Alice's song" })).not.toBeInTheDocument()
  })

  it('saves once every song has every category', async () => {
    renderPanel()
    const save = screen.getByRole('button', { name: 'Save ratings' })
    expect(save).toBeDisabled()

    await userEvent.click(star(4, 'Vibe', 'Bob'))
    await userEvent.click(star(2, 'Replay', 'Bob'))
    await userEvent.click(star(5, 'Vibe', 'Cara'))
    expect(save).toBeDisabled()
    await userEvent.click(star(1, 'Replay', 'Cara'))
    await userEvent.click(save)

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
    renderPanel(round({ ratedBy: { alice: true } }))
    expect(star(3, 'Vibe', 'Bob')).toBeChecked()
    expect(screen.queryByRole('group', { name: 'Replay' })).not.toBeInTheDocument()
    await userEvent.click(star(1, 'Vibe', 'Bob'))
    await userEvent.click(screen.getByRole('button', { name: 'Update ratings' }))
    expect(saveRatings).toHaveBeenCalledWith('1', 'alice', {
      bob: { vibe: 1 },
      cara: { vibe: 5 },
    })
  })

  it('says who is still to rate while ratings are hidden', () => {
    renderPanel(round({ ratedBy: { alice: true } }))
    expect(screen.getByRole('heading', { name: 'Ratings: 1 / 3 rated' })).toBeInTheDocument()
    expect(screen.getByText(/Waiting for Bob, Cara\./)).toBeInTheDocument()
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
    renderPanel()
    await userEvent.click(screen.getByRole('button', { name: 'Update ratings' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Rating opens once every card')
  })

  describe('once revealed', () => {
    const rating = (scores: Rating['scores']): Rating => ({ scores, categoriesSnapshot: cats })
    beforeEach(() => {
      const mine = rating({ bob: { vibe: 5, replay: 3 }, cara: { vibe: 2, replay: 2 } })
      ratings.current = {
        mine,
        all: new Map([
          ['alice', mine],
          ['bob', rating({ alice: { vibe: 4, replay: 4 }, cara: { vibe: 4, replay: 4 } })],
        ]),
      }
    })

    it("shows each song's score and everyone's stars", () => {
      renderPanel(round({ ratedBy: { alice: true, bob: true, cara: true }, ratingsRevealed: true }))
      const cara = screen.getByRole('listitem', { name: "Cara's ratings" })
      expect(cara).toHaveTextContent("Cara's song: 3.0 ★")
      const rows = within(cara).getAllByRole('row')
      expect(rows.map((r) => r.textContent)).toEqual([
        'FromVibeReplay',
        'Alice22',
        'Bob44',
        'Average3.03.0',
      ])
      expect(screen.getByRole('listitem', { name: "Bob's ratings" })).toHaveTextContent(
        "Bob's song: 4.0 ★",
      )
      expect(screen.getByRole('listitem', { name: "Alice's ratings" })).toHaveTextContent(
        "Alice's song: 4.0 ★",
      )
    })

    it("shows them after the round, even if someone didn't rate", () => {
      renderPanel(round({ ratedBy: { alice: true, bob: true } }), false)
      expect(screen.queryByText(/Waiting for/)).not.toBeInTheDocument()
      expect(screen.getByRole('listitem', { name: "Cara's ratings" })).toBeInTheDocument()
    })
  })

  it('has nothing to rate for the only submitter', () => {
    renderPanel(
      round({ submissionStatus: { alice: { at, late: false } }, flipped: { alice: true } }),
    )
    expect(screen.getByText('There are no other songs to rate.')).toBeInTheDocument()
  })
})
