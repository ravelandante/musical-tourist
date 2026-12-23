import { FirebaseError } from 'firebase/app'
import { useState } from 'react'
import { signInWithGoogle } from '@/firebase/auth'

/** The passport's cover: gold on navy, all there is to see until you sign in. */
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
    <main className="cover">
      <h1>musical-tourist</h1>
      <Emblem />
      <p className="cover-kind">Passport</p>
      <p className="cover-tagline">A weekly world-music challenge.</p>
      <button onClick={signIn}>Sign in with Google</button>
      {error && <p role="alert">{error}</p>}
    </main>
  )
}

/** A globe in a ring, stamped in gold like the crest on a passport. */
function Emblem() {
  return (
    <svg className="cover-emblem" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="57" />
      <circle cx="60" cy="60" r="53" strokeWidth="0.75" />
      <circle cx="60" cy="60" r="42" />
      <ellipse cx="60" cy="60" rx="15" ry="42" />
      <ellipse cx="60" cy="60" rx="31" ry="42" />
      <path d="M60 18v84M18 60h84M23.6 39h72.8M23.6 81h72.8" />
    </svg>
  )
}
