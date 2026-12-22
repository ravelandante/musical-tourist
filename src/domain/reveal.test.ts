import { describe, expect, it } from 'vitest'
import { revealCards } from '@/domain/reveal'

describe('revealCards', () => {
  it('has a card for each member who submitted, in turn order', () => {
    const cards = revealCards(
      ['alice', 'bob', 'cara'],
      { cara: { late: true }, alice: { late: false } },
      {},
    )
    expect(cards).toEqual([
      { uid: 'alice', late: false, flipped: false },
      { uid: 'cara', late: true, flipped: false },
    ])
  })

  it('marks the flipped cards', () => {
    const cards = revealCards(
      ['alice', 'bob'],
      { alice: { late: false }, bob: { late: false } },
      { bob: true },
    )
    expect(cards.map((c) => c.flipped)).toEqual([false, true])
  })

  it('puts a submitter who is no longer a member last', () => {
    const cards = revealCards(['alice'], { zed: { late: false }, alice: { late: false } }, {})
    expect(cards.map((c) => c.uid)).toEqual(['alice', 'zed'])
  })

  it('has no cards when nobody has submitted', () => {
    expect(revealCards(['alice', 'bob'], {}, {})).toEqual([])
  })
})
