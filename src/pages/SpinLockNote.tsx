import { spinLock } from '@/domain'
import type { Round } from '@/firebase/model'
import { useNow } from '@/session/useNow'

/** Why the next spin is still locked. Renders nothing once it's unlocked. */
export function SpinLockNote({ round, nextSpinner }: { round: Round; nextSpinner: string }) {
  const now = useNow()
  const lock = spinLock({ ...round, deadline: round.deadline.toDate() }, now)
  if (!lock) return null

  const faceDown = Object.keys(round.submissionStatus).filter((uid) => !(uid in round.flipped))
  const reason =
    lock === 'face-down'
      ? `once every card is flipped (${faceDown.length} still face down)`
      : 'once a song is in, or at the deadline'
  return (
    <p className="note">
      Next to spin: <strong>{nextSpinner}</strong>. The spin unlocks {reason}.
    </p>
  )
}
