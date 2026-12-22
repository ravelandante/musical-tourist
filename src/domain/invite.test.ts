import { describe, expect, it } from 'vitest'
import { inviteExpiresAt, inviteState, newInviteToken } from '@/domain/invite'

const createdAt = new Date('2027-01-01T12:00Z')

describe('inviteState', () => {
  it('is valid for 7 days', () => {
    expect(inviteState({ createdAt }, new Date('2027-01-08T11:59Z'))).toBe('valid')
  })

  it('expires after exactly 7 days', () => {
    expect(inviteExpiresAt(createdAt)).toEqual(new Date('2027-01-08T12:00Z'))
    expect(inviteState({ createdAt }, new Date('2027-01-08T12:00Z'))).toBe('expired')
  })

  it('is used once someone has redeemed it, even if expired since', () => {
    expect(inviteState({ createdAt, usedBy: 'bob' }, createdAt)).toBe('used')
    expect(inviteState({ createdAt, usedBy: 'bob' }, new Date('2027-02-01Z'))).toBe('used')
  })
})

describe('newInviteToken', () => {
  it('is URL-safe and 22 characters (128 bits)', () => {
    const token = newInviteToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/)
  })

  it('is different every time', () => {
    const tokens = new Set(Array.from({ length: 100 }, newInviteToken))
    expect(tokens.size).toBe(100)
  })
})
