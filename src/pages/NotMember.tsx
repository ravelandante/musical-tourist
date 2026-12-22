import type { User } from 'firebase/auth'
import { signOut } from '@/firebase/auth'

export function NotMember({ user }: { user: User }) {
  return (
    <main className="page">
      <h1>You're not in this group</h1>
      <p>
        You're signed in as <strong>{user.email}</strong>. To join, ask a member for an invite link.
      </p>
      <button onClick={() => signOut()}>Sign out</button>
    </main>
  )
}
