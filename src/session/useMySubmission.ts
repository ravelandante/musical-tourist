import { onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { submissionRef, type Submission } from '@/firebase/model'

/** The member's own submission for a round, live. Undefined while loading, null if none yet. */
export function useMySubmission(roundId: string, uid: string): Submission | null | undefined {
  const key = `${roundId}/${uid}`
  const [loaded, setLoaded] = useState<{ key: string; value: Submission | null } | null>(null)
  useEffect(
    () =>
      onSnapshot(submissionRef(roundId, uid), (snap) => {
        setLoaded({ key, value: snap.exists() ? (snap.data() as Submission) : null })
      }),
    [roundId, uid, key],
  )
  return loaded?.key === key ? loaded.value : undefined
}
