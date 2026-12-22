import { describe, expect, it } from 'vitest'
import { nextSpinner } from '@/domain/turns'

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
