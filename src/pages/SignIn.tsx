import { FirebaseError } from 'firebase/app'
import { useState } from 'react'
import { signInWithGoogle } from '@/firebase/auth'

export function SignIn() {
  const [error, setError] = useState<string | null>(null)

  async function signIn() {
    setError(null)
    try {
      await signInWithGoogle()
    } catch (e) {
      const closed =
        e instanceof FirebaseError &&
        ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)
      if (!closed) setError('Sign-in failed. Please try again.')
    }
  }

  return (
    <main className="page">
      <h1>musical-tourist</h1>
      <p>A weekly world-music challenge.</p>
      <button onClick={signIn}>Sign in with Google</button>
      {error && <p role="alert">{error}</p>}
    </main>
  )
}
