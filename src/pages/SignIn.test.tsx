import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FirebaseError } from 'firebase/app'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { signInWithGoogle } from '@/firebase/auth'
import { SignIn } from './SignIn'

vi.mock('@/firebase/auth', () => ({ signInWithGoogle: vi.fn() }))

const signIn = () => userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }))

beforeEach(() => {
  vi.mocked(signInWithGoogle).mockReset()
})

describe('SignIn', () => {
  it("is the passport's cover, with the way in", async () => {
    render(<SignIn />)
    expect(screen.getByRole('main')).toHaveClass('cover')
    expect(screen.getByRole('heading', { level: 1, name: 'musical-tourist' })).toBeInTheDocument()
    await signIn()
    expect(signInWithGoogle).toHaveBeenCalledOnce()
  })

  it('says when signing in fails', async () => {
    vi.mocked(signInWithGoogle).mockRejectedValue(new Error('nope'))
    render(<SignIn />)
    await signIn()
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign-in failed')
  })

  it('says nothing when the popup is just closed', async () => {
    vi.mocked(signInWithGoogle).mockRejectedValue(
      new FirebaseError('auth/popup-closed-by-user', 'closed'),
    )
    render(<SignIn />)
    await signIn()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
