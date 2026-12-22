import { render, screen } from '@testing-library/react'
import type { User } from 'firebase/auth'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@/App'
import type { Session } from '@/session/useSession'

const session = vi.hoisted(() => ({ current: { status: 'loading' } as Session }))

vi.mock('@/session/useSession', () => ({
  useSession: () => ({ ...session.current, recheck: () => {} }),
}))
vi.mock('@/firebase/auth', () => ({ signInWithGoogle: vi.fn(), signOut: vi.fn() }))
vi.mock('@/firebase/membership', () => ({
  fetchInvite: vi.fn(() => new Promise(() => {})),
  redeemInvite: vi.fn(),
}))

const user = { uid: 'carol', email: 'carol@example.com', displayName: 'Carol' } as User

describe('App gate', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/')
  })

  it('shows loading until auth is known', () => {
    session.current = { status: 'loading' }
    render(<App />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
  })

  it('asks signed-out users to sign in, even on an invite link', () => {
    session.current = { status: 'signed-out' }
    window.history.pushState({}, '', '/join/abc')
    render(<App />)
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument()
  })

  it('tells signed-in non-members they are not in the group', () => {
    session.current = { status: 'not-member', user }
    render(<App />)
    expect(screen.getByRole('heading', { name: "You're not in this group" })).toBeInTheDocument()
    expect(screen.getByText('carol@example.com')).toBeInTheDocument()
  })

  it('lets non-members open an invite link', () => {
    session.current = { status: 'not-member', user }
    window.history.pushState({}, '', '/join/abc')
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Join musical-tourist' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Checking your invite')
  })
})
