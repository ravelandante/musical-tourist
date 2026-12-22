import { onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { ratingRef, ratingsRef, type Rating } from '@/firebase/model'

export interface RatingsState {
  /** Your own rating: undefined while loading, null if you haven't rated. */
  mine: Rating | null | undefined
  /** Everyone's ratings by rater, once they can be seen; otherwise null. */
  all: Map<string, Rating> | null
}

/**
 * The round's ratings, live. Until `visible`, only your own can be read (the rules refuse the
 * rest), so only that one is listened to.
 */
export function useRatings(roundId: string, uid: string, visible: boolean): RatingsState {
  const key = `${roundId}/${uid}/${visible}`
  const [loaded, setLoaded] = useState<{ key: string; state: RatingsState } | null>(null)

  useEffect(() => {
    if (visible) {
      return onSnapshot(ratingsRef(roundId), (snap) => {
        const all = new Map(snap.docs.map((d) => [d.id, d.data() as Rating]))
        setLoaded({ key, state: { mine: all.get(uid) ?? null, all } })
      })
    }
    return onSnapshot(ratingRef(roundId, uid), (snap) => {
      setLoaded({
        key,
        state: { mine: snap.exists() ? (snap.data() as Rating) : null, all: null },
      })
    })
  }, [roundId, uid, visible, key])

  return loaded?.key === key ? loaded.state : { mine: undefined, all: null }
}
