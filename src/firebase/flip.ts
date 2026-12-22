import { runTransaction, serverTimestamp } from 'firebase/firestore'
import { logActivity } from './activity'
import { db } from './index'
import { groupRef, roundRef, submissionRef, type Group, type Round } from './model'

export class FlipError extends Error {
  constructor() {
    super('This round has closed: the next country has been spun')
  }
}

/**
 * Flips `ownerId`'s card in the current round: their song becomes readable by everyone. Can't
 * be undone. Flipping a card that's already face up (say, by someone else a moment earlier)
 * does nothing.
 */
export function flipCard(uid: string, roundId: string, ownerId: string): Promise<void> {
  return runTransaction(db, async (tx) => {
    const group = (await tx.get(groupRef())).data() as Group
    if (group.state.currentRoundId !== roundId) throw new FlipError()
    const round = (await tx.get(roundRef(roundId))).data() as Round
    if (round.flipped[ownerId]) return

    tx.update(submissionRef(roundId, ownerId), { flippedAt: serverTimestamp() })
    tx.update(roundRef(roundId), { [`flipped.${ownerId}`]: true })
    logActivity(tx, roundId, uid, 'flip', { ownerId })
  })
}
