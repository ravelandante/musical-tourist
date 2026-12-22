import { onSnapshot, orderBy, query } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { archiveRounds } from '@/domain'
import { roundsRef, type Round } from '@/firebase/model'

/** Every round but the current one, newest first, live. Undefined while loading. */
export function useArchive(currentRoundId: string | null): [string, Round][] | undefined {
  const [rounds, setRounds] = useState<[string, Round][] | undefined>(undefined)
  useEffect(
    () =>
      onSnapshot(query(roundsRef(), orderBy('number', 'desc')), (snap) => {
        setRounds(snap.docs.map((d) => [d.id, d.data() as Round]))
      }),
    [],
  )
  return rounds && archiveRounds(rounds, currentRoundId)
}
