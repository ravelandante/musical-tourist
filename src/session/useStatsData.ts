import { getDoc } from 'firebase/firestore'
import { useEffect, useRef, useState } from 'react'
import { songKey, type StatsInput, type StatsRound } from '@/domain'
import { submissionRef, type Round, type Submission } from '@/firebase/model'
import { useMapData } from './useMapData'

export interface StatsData extends StatsInput {
  /** The firestore rounds, oldest first, for the page's season list. */
  raw: [string, Round][]
}

export function toStatsRound(id: string, round: Round): StatsRound {
  return {
    id,
    number: round.number,
    season: round.season,
    country: round.country,
    spinnerId: round.spinnerId,
    spunAt: round.spunAt.toDate(),
    rerolls: round.rerolls,
    submissionStatus: round.submissionStatus,
  }
}

/**
 * Everything the stats page needs: every round and visible rating (live, from the map's data),
 * and the song behind every flipped card. Songs are read once each, not listened to: after the
 * flip only the link can change, and the stats don't use it. Undefined while the rounds load.
 */
export function useStatsData(currentRoundId: string | null): StatsData | undefined {
  const map = useMapData(currentRoundId)

  // A card can only be read once flipped, so only flipped cards are asked for.
  const wanted = (map?.rounds ?? []).flatMap(([id, round]) =>
    Object.keys(round.flipped)
      .filter((uid) => uid in round.submissionStatus)
      .map((uid) => songKey(id, uid)),
  )
  const key = wanted.join(',')

  const [songs, setSongs] = useState<ReadonlyMap<string, Submission>>(new Map())
  const requested = useRef(new Set<string>())
  useEffect(() => {
    for (const k of key.split(',').filter(Boolean)) {
      if (requested.current.has(k)) continue
      requested.current.add(k)
      const [roundId, uid] = k.split('/')
      getDoc(submissionRef(roundId, uid)).then(
        (snap) => {
          if (snap.exists()) setSongs((prev) => new Map(prev).set(k, snap.data() as Submission))
        },
        // Try again the next time the set of cards changes.
        () => requested.current.delete(k),
      )
    }
  }, [key])

  if (!map) return undefined
  return {
    raw: map.rounds,
    rounds: map.rounds.map(([id, round]) => toStatsRound(id, round)),
    ratingsByRound: map.ratingsByRound,
    songs,
  }
}
