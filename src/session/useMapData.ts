import { onSnapshot, orderBy, query } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { ratingsVisible } from '@/domain'
import { ratingsRef, roundsRef, type Rating, type Round } from '@/firebase/model'

export interface MapData {
  /** Every round, oldest first. */
  rounds: [string, Round][]
  /** The ratings that can be seen, by round id. A round is missing until its ratings load. */
  ratingsByRound: ReadonlyMap<string, Rating[]>
}

/**
 * Every round and every rating members can see, live. Undefined while the rounds load.
 * Ratings are read one round at a time: the rules decide per round, so a collection-group
 * query would be refused. Rounds with no songs have no ratings, so they aren't listened to.
 */
export function useMapData(currentRoundId: string | null): MapData | undefined {
  const [rounds, setRounds] = useState<[string, Round][] | undefined>(undefined)
  useEffect(
    () =>
      onSnapshot(query(roundsRef(), orderBy('number', 'asc')), (snap) => {
        setRounds(snap.docs.map((d) => [d.id, d.data() as Round]))
      }),
    [],
  )

  const visible = (rounds ?? [])
    .filter(
      ([id, round]) =>
        Object.keys(round.submissionStatus).length > 0 &&
        ratingsVisible(round, id === currentRoundId),
    )
    .map(([id]) => id)
  const key = visible.join(',')

  // Kept across changes to the visible set, so a newly revealed round doesn't blank the rest.
  const [loaded, setLoaded] = useState<ReadonlyMap<string, Rating[]>>(new Map())
  useEffect(() => {
    const unsubscribes = key
      .split(',')
      .filter(Boolean)
      .map((id) =>
        onSnapshot(ratingsRef(id), (snap) => {
          const ratings = snap.docs.map((d) => d.data() as Rating)
          setLoaded((prev) => new Map(prev).set(id, ratings))
        }),
      )
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe())
  }, [key])

  if (!rounds) return undefined
  const ratingsByRound = new Map(
    visible.flatMap((id) => {
      const ratings = loaded.get(id)
      return ratings ? [[id, ratings] as const] : []
    }),
  )
  return { rounds, ratingsByRound }
}
