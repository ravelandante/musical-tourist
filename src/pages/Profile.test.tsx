import { render, screen } from '@testing-library/react'
import type { User } from 'firebase/auth'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@/domain'
import type { Group } from '@/firebase/model'
import { MemberContext } from '@/session/MemberContext'
import type { MemberWithId } from '@/session/useMembers'
import { Profile } from './Profile'

vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/firebase/auth', () => ({ signOut: vi.fn() }))
vi.mock('@/firebase/membership', () => ({
  createInvite: vi.fn(),
  inviteUrl: vi.fn(),
  updateProfile: vi.fn(),
}))

const members = new Map<string, MemberWithId>([
  ['alice', { uid: 'alice', displayName: 'Alice', colour: '#123456', joinedAt: null }],
  ['bob', { uid: 'bob', displayName: 'Bob', colour: '#654321', joinedAt: null }],
])
vi.mock('@/session/useMembers', () => ({ useMembers: () => members }))

const group: Group = {
  name: 'Test',
  timezone: 'Africa/Johannesburg',
  memberIds: ['alice', 'bob'],
  adminIds: ['alice'],
  config: DEFAULT_CONFIG,
  state: { currentRoundId: '1', nextSpinnerId: 'bob', cycle: 1, playedThisCycle: [] },
}

function renderProfile(uid: string) {
  render(
    <MemoryRouter>
      <MemberContext value={{ user: { uid, email: `${uid}@example.com` } as User, group }}>
        <Profile />
      </MemberContext>
    </MemoryRouter>,
  )
}

describe('Profile', () => {
  it('links admins to the Admin page', () => {
    renderProfile('alice')
    expect(screen.getByRole('link', { name: 'Correct the current round' })).toHaveAttribute(
      'href',
      '/admin',
    )
  })

  it('shows no Admin link to other members', () => {
    renderProfile('bob')
    expect(screen.queryByRole('heading', { name: 'Admin' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Correct the current round' }),
    ).not.toBeInTheDocument()
  })
})
