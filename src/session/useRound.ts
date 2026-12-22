import { onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { roundRef, type Round } from '@/firebase/model'

/** A round, live. Undefined while loading, null if there's no such round (or no id). */
export function useRound(roundId: string | null): Round | null | undefined {
  const [loaded, setLoaded] = useState<{ id: string; round: Round | null } | null>(null)
  useEffect(() => {
    if (roundId === null) return
    return onSnapshot(roundRef(roundId), (snap) => {
      setLoaded({ id: roundId, round: snap.exists() ? (snap.data() as Round) : null })
    })
  }, [roundId])
  if (roundId === null) return null
  return loaded?.id === roundId ? loaded.round : undefined
}
