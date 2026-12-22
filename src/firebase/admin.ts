import { runTransaction, Timestamp } from 'firebase/firestore'
import { deadlineProblem, restatus } from '@/domain'
import { logActivity } from './activity'
import { db } from './index'
import { groupRef, roundRef, type Group, type Round } from './model'

export class AdminError extends Error {}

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
      throw new AdminError('This round has closed: the next country has been spun')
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

export const DEADLINE_PROBLEMS = {
  invalid: 'Pick a date and a time',
  'before-spin': "The deadline can't be before the spin",
  'too-far': 'The deadline can be at most four weeks away',
} as const
