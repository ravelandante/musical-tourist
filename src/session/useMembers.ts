import { onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { membersRef, type Member } from '@/firebase/model'

export type MemberWithId = Member & { uid: string }

/** Every member's profile, live. Null while loading. */
export function useMembers(): Map<string, MemberWithId> | null {
  const [members, setMembers] = useState<Map<string, MemberWithId> | null>(null)
  useEffect(
    () =>
      onSnapshot(membersRef(), (snap) => {
        setMembers(new Map(snap.docs.map((d) => [d.id, { ...(d.data() as Member), uid: d.id }])))
      }),
    [],
  )
  return members
}
