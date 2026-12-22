import { onAuthStateChanged, type User } from 'firebase/auth'
import { onSnapshot } from 'firebase/firestore'
import { useCallback, useEffect, useState } from 'react'
import { auth } from '@/firebase'
import { groupRef, type Group } from '@/firebase/model'

export type Session =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'not-member'; user: User }
  | { status: 'member'; user: User; group: Group }

interface GroupState {
  uid: string
  attempt: number
  group: Group | null
}

/**
 * Who is signed in, and whether they're in the group. Reading the group is how membership is
 * checked: the rules refuse it to non-members. Call `recheck` after joining, because a refused
 * listener stops for good.
 */
export function useSession(): Session & { recheck: () => void } {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [attempt, setAttempt] = useState(0)
  const [groupState, setGroupState] = useState<GroupState | null>(null)

  useEffect(() => onAuthStateChanged(auth, setUser), [])

  useEffect(() => {
    if (!user) return
    const uid = user.uid
    return onSnapshot(
      groupRef(),
      (snap) => {
        const group = snap.exists() ? (snap.data() as Group) : null
        const isMember = group?.memberIds.includes(uid) ?? false
        setGroupState({ uid, attempt, group: isMember ? group : null })
      },
      () => setGroupState({ uid, attempt, group: null }),
    )
  }, [user, attempt])

  const recheck = useCallback(() => setAttempt((n) => n + 1), [])

  if (user === undefined) return { status: 'loading', recheck }
  if (user === null) return { status: 'signed-out', recheck }
  // Ignore a result for a different user or an older attempt.
  if (!groupState || groupState.uid !== user.uid || groupState.attempt !== attempt) {
    return { status: 'loading', recheck }
  }
  if (!groupState.group) return { status: 'not-member', user, recheck }
  return { status: 'member', user, group: groupState.group, recheck }
}
