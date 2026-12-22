import { onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { memberSeasonRef, type MemberSeason } from '@/firebase/model'

/** A member's re-roll record for a season, live. Undefined while loading, null if none yet. */
export function useMemberSeason(season: number, uid: string): MemberSeason | null | undefined {
  const key = `${season}/${uid}`
  const [loaded, setLoaded] = useState<{ key: string; value: MemberSeason | null } | null>(null)
  useEffect(
    () =>
      onSnapshot(memberSeasonRef(season, uid), (snap) => {
        setLoaded({ key, value: snap.exists() ? (snap.data() as MemberSeason) : null })
      }),
    [season, uid, key],
  )
  return loaded?.key === key ? loaded.value : undefined
}
