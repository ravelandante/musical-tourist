import { describe, expect, it } from 'vitest'
import { archiveRounds, bySeason } from './archive'

const r = (n: number) => [String(n), { number: n }] as const

describe('archiveRounds', () => {
  it('lists past rounds newest first, leaving out the current one', () => {
    const ids = archiveRounds([r(1), r(3), r(2), r(4)], '4').map(([id]) => id)
    expect(ids).toEqual(['3', '2', '1'])
  })

  it('sorts by number, not by id as text', () => {
    const ids = archiveRounds([r(9), r(10), r(2)], null).map(([id]) => id)
    expect(ids).toEqual(['10', '9', '2'])
  })

  it('is empty before the second spin', () => {
    expect(archiveRounds([r(1)], '1')).toEqual([])
    expect(archiveRounds([], null)).toEqual([])
  })
})

describe('bySeason', () => {
  const s = (n: number, season: number) => [String(n), { number: n, season }] as const

  it('groups rounds by season, newest season first, keeping their order', () => {
    const groups = bySeason([s(5, 2028), s(4, 2028), s(3, 2027), s(2, 2027), s(1, 2027)])
    expect(groups.map((g) => [g.season, g.rounds.map(([id]) => id)])).toEqual([
      [2028, ['5', '4']],
      [2027, ['3', '2', '1']],
    ])
  })

  it('sorts seasons even if the rounds arrive out of season order', () => {
    expect(bySeason([s(1, 2027), s(2, 2029), s(3, 2028)]).map((g) => g.season)).toEqual([
      2029, 2028, 2027,
    ])
  })

  it('is empty with no rounds', () => {
    expect(bySeason([])).toEqual([])
  })
})
