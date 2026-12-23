import { describe, expect, it } from 'vitest'
import { moveItem, nextSpinner, sameMembers } from '@/domain/turns'

const MEMBERS = ['alice', 'bob', 'carol']

describe('nextSpinner', () => {
  it('moves to the next member in the turn order', () => {
    expect(nextSpinner(MEMBERS, 'alice')).toBe('bob')
    expect(nextSpinner(MEMBERS, 'bob')).toBe('carol')
  })

  it('wraps round to the first member', () => {
    expect(nextSpinner(MEMBERS, 'carol')).toBe('alice')
  })

  it('starts with the first member', () => {
    expect(nextSpinner(MEMBERS, null)).toBe('alice')
  })

  it('falls back to the first member if the spinner has left', () => {
    expect(nextSpinner(MEMBERS, 'dave')).toBe('alice')
  })

  it('works with a single member', () => {
    expect(nextSpinner(['alice'], 'alice')).toBe('alice')
  })

  it('throws for an empty group', () => {
    expect(() => nextSpinner([], null)).toThrow()
  })
})

describe('moveItem', () => {
  it('moves an item up or down, leaving the original alone', () => {
    expect(moveItem(MEMBERS, 2, -1)).toEqual(['alice', 'carol', 'bob'])
    expect(moveItem(MEMBERS, 0, 1)).toEqual(['bob', 'alice', 'carol'])
    expect(MEMBERS).toEqual(['alice', 'bob', 'carol'])
  })

  it('changes nothing past either end', () => {
    expect(moveItem(MEMBERS, 0, -1)).toEqual(MEMBERS)
    expect(moveItem(MEMBERS, 2, 1)).toEqual(MEMBERS)
  })
})

describe('sameMembers', () => {
  it('ignores the order, but not who is in it', () => {
    expect(sameMembers(['carol', 'alice', 'bob'], MEMBERS)).toBe(true)
    expect(sameMembers(['alice', 'bob'], MEMBERS)).toBe(false)
    expect(sameMembers(['alice', 'bob', 'dave'], MEMBERS)).toBe(false)
    expect(sameMembers(['alice', 'bob', 'bob'], MEMBERS)).toBe(false)
  })
})
