import { Link } from 'react-router'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'

/** Placeholder until the This Round page (roadmap step 11). */
export function Home() {
  const { user, group } = useMember()
  const members = useMembers()
  const me = members?.get(user.uid)
  const name = (uid: string) => members?.get(uid)?.displayName ?? '…'

  return (
    <main className="page">
      <h1>Hi {me?.displayName ?? user.displayName}</h1>
      <p>
        Next to spin: <strong>{name(group.state.nextSpinnerId)}</strong>
      </p>
      <h2>Turn order</h2>
      <ol className="members">
        {group.memberIds.map((uid) => (
          <li key={uid}>
            <span className="dot" style={{ background: members?.get(uid)?.colour }} />
            {name(uid)}
          </li>
        ))}
      </ol>
      <p>
        <Link to="/profile">Profile & invites</Link>
      </p>
    </main>
  )
}
