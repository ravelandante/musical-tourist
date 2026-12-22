import { runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore'
import { canRevealRatings, deadlineProblem, faceDownCards, restatus } from '@/domain'
import { logActivity } from './activity'
import { db } from './index'
import { groupRef, roundRef, submissionRef, type Group, type Round } from './model'

export class AdminError extends Error {}

const CLOSED = 'This round has closed: the next country has been spun'

/**
 * Makes `nextId` the next spinner (admins only: the rules refuse anyone else). The turn order
 * carries on from them. Logged in the current round, if there is one.
 */
export function setNextSpinner(uid: string, nextId: string): Promise<void> {
  return runTransaction(db, async (tx) => {
    const group = (await tx.get(groupRef())).data() as Group
    const from = group.state.nextSpinnerId
    if (from === nextId) return

    tx.update(groupRef(), { 'state.nextSpinnerId': nextId })
    if (group.state.currentRoundId) {
      logActivity(tx, group.state.currentRoundId, uid, 'next-spinner', { from, to: nextId })
    }
  })
}

/**
 * Moves the current round's deadline (admins only), and re-marks songs already in as on time or
 * late against it. Returns the flags that changed, by member.
 */
export function changeDeadline(
  uid: string,
  roundId: string,
  deadline: Date,
): Promise<Record<string, boolean>> {
  return runTransaction(db, async (tx) => {
    const group = (await tx.get(groupRef())).data() as Group
    if (group.state.currentRoundId !== roundId) {
      throw new AdminError(CLOSED)
    }
    const round = (await tx.get(roundRef(roundId))).data() as Round
    const problem = deadlineProblem(deadline, round.spunAt.toDate(), new Date())
    if (problem) throw new AdminError(DEADLINE_PROBLEMS[problem])
    const from = round.deadline.toMillis()
    if (from === deadline.getTime()) return {}

    const statuses = Object.fromEntries(
      Object.entries(round.submissionStatus).map(([u, s]) => [
        u,
        { at: s.at.toDate(), late: s.late },
      ]),
    )
    const changes = restatus(statuses, deadline)
    tx.update(roundRef(roundId), {
      deadline: Timestamp.fromDate(deadline),
      ...Object.fromEntries(
        Object.entries(changes).map(([u, late]) => [`submissionStatus.${u}.late`, late]),
      ),
    })
    logActivity(tx, roundId, uid, 'deadline', { from, to: deadline.getTime() })
    return changes
  })
}

/**
 * Flips every face-down card in the current round at once (admins only), and returns whose they
 * were. Nothing happens if they're all face up already.
 */
export function flipAllCards(uid: string, roundId: string): Promise<string[]> {
  return runTransaction(db, async (tx) => {
    const group = (await tx.get(groupRef())).data() as Group
    if (group.state.currentRoundId !== roundId) throw new AdminError(CLOSED)
    const round = (await tx.get(roundRef(roundId))).data() as Round
    const ownerIds = faceDownCards(round, group.memberIds)
    if (ownerIds.length === 0) return []

    for (const ownerId of ownerIds) {
      tx.update(submissionRef(roundId, ownerId), { flippedAt: serverTimestamp() })
    }
    tx.update(
      roundRef(roundId),
      Object.fromEntries(ownerIds.map((ownerId) => [`flipped.${ownerId}`, true])),
    )
    logActivity(tx, roundId, uid, 'flip-all', { ownerIds })
    return ownerIds
  })
}

/**
 * Reveals the current round's ratings before everyone has rated (admins only). Every card must
 * be face up. Nothing happens if they're revealed already.
 */
export function revealRatings(uid: string, roundId: string): Promise<void> {
  return runTransaction(db, async (tx) => {
    const group = (await tx.get(groupRef())).data() as Group
    if (group.state.currentRoundId !== roundId) throw new AdminError(CLOSED)
    const round = (await tx.get(roundRef(roundId))).data() as Round
    if (round.ratingsRevealed) return
    if (!canRevealRatings(round)) {
      throw new AdminError('Every card has to be face up before the ratings can be revealed')
    }

    tx.update(roundRef(roundId), { ratingsRevealed: true })
    logActivity(tx, roundId, uid, 'reveal-ratings', {})
  })
}

export const DEADLINE_PROBLEMS = {
  invalid: 'Pick a date and a time',
  'before-spin': "The deadline can't be before the spin",
  'too-far': 'The deadline can be at most four weeks away',
} as const
