import { onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { submissionRef, type Submission } from '@/firebase/model'

/**
 * The songs behind a round's flipped cards, live, keyed by uid. One listener per card: a
 * collection query would be refused, since the rules can't prove it only returns flipped ones.
 * A card's song is missing from the map until it has loaded.
 */
export function useFlippedSubmissions(roundId: string, uids: string[]): Map<string, Submission> {
  const key = `${roundId}/${[...uids].sort().join(',')}`
  const [loaded, setLoaded] = useState<{ key: string; songs: Map<string, Submission> }>({
    key,
    songs: new Map(),
  })

  useEffect(() => {
    const ids = key.split('/')[1].split(',').filter(Boolean)
    const unsubscribes = ids.map((uid) =>
      onSnapshot(submissionRef(roundId, uid), (snap) => {
        setLoaded((prev) => {
          const songs = new Map(prev.key === key ? prev.songs : [])
          if (snap.exists()) songs.set(uid, snap.data() as Submission)
          else songs.delete(uid)
          return { key, songs }
        })
      }),
    )
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe())
  }, [roundId, key])

  return loaded.key === key ? loaded.songs : new Map()
}
