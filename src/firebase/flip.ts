import { runTransaction, serverTimestamp } from 'firebase/firestore'
import { flipsOpen } from '@/domain'
import { logActivity } from './activity'
import { db } from './index'
import { groupRef, roundRef, submissionRef, type Group, type Round } from './model'

export class FlipError extends Error {
  constructor(reason: 'round-closed' | 'too-early') {
    super(
      reason === 'round-closed'
        ? 'This round has closed: the next country has been spun'
        : "Cards can't be flipped until the deadline has passed",
    )
  }
}

/**
 * Flips `ownerId`'s card in the current round, once its deadline has passed: their song
 * becomes readable by everyone. Can't be undone. Flipping a card that's already face up (say, by someone else a moment earlier)
 * does nothing.
 */
export function flipCard(uid: string, roundId: string, ownerId: string): Promise<void> {
  return runTransaction(db, async (tx) => {
    const group = (await tx.get(groupRef())).data() as Group
    if (group.state.currentRoundId !== roundId) throw new FlipError('round-closed')
    const round = (await tx.get(roundRef(roundId))).data() as Round
    if (round.flipped[ownerId]) return
    if (!flipsOpen(round.deadline.toDate(), new Date())) throw new FlipError('too-early')

    tx.update(submissionRef(roundId, ownerId), { flippedAt: serverTimestamp() })
    tx.update(roundRef(roundId), { [`flipped.${ownerId}`]: true })
    logActivity(tx, roundId, uid, 'flip', { ownerId })
  })
}
