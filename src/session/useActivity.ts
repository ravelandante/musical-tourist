import { onSnapshot, orderBy, query } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import type { Activity } from '@/domain'
import { activityRef } from '@/firebase/activity'

/** The round's activity log, oldest first, live. Undefined while loading. */
export function useActivity(roundId: string | null): Activity[] | undefined {
  const [loaded, setLoaded] = useState<{ roundId: string; entries: Activity[] } | null>(null)

  useEffect(() => {
    if (roundId === null) return
    return onSnapshot(query(activityRef(roundId), orderBy('at')), (snap) => {
      const entries = snap.docs.map((d) => {
        // A just-written entry has no server time yet: estimate it so it shows straight away.
        const data = d.data({ serverTimestamps: 'estimate' })
        return { ...data, at: data.at.toDate() } as Activity
      })
      setLoaded({ roundId, entries })
    })
  }, [roundId])

  if (roundId === null) return []
  return loaded?.roundId === roundId ? loaded.entries : undefined
}
