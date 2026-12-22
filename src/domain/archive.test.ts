import { describe, expect, it } from 'vitest'
import { archiveRounds } from './archive'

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
