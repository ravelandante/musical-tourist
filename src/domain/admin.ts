/** Admin corrections to the current round (the Admin page). */

/** How far ahead an admin may move a deadline. Keep in sync with changesDeadline() in firestore.rules. */
export const MAX_DEADLINE_DAYS = 28

const DAY_MS = 24 * 60 * 60 * 1000

export type DeadlineProblem = 'invalid' | 'before-spin' | 'too-far'

/**
 * Why an admin can't move the deadline to `deadline`, or null if they can. Any time from the
 * spin onwards will do, past times included: a deadline of now unlocks a round nobody played.
 */
export function deadlineProblem(deadline: Date, spunAt: Date, now: Date): DeadlineProblem | null {
  if (Number.isNaN(deadline.getTime())) return 'invalid'
  if (deadline.getTime() < spunAt.getTime()) return 'before-spin'
  if (deadline.getTime() > now.getTime() + MAX_DEADLINE_DAYS * DAY_MS) return 'too-far'
  return null
}

/**
 * The late flags that change when the deadline moves to `deadline`, by member. A song counts
 * from when it last went in (its first submission, or a song change after the deadline), and is
 * on time at or before the deadline, as the rules decide when it's submitted.
 */
export function restatus(
  statusByUid: Record<string, { at: Date; late: boolean }>,
  deadline: Date,
): Record<string, boolean> {
  const changes: Record<string, boolean> = {}
  for (const [uid, { at, late }] of Object.entries(statusByUid)) {
    const lateNow = at.getTime() > deadline.getTime()
    if (lateNow !== late) changes[uid] = lateNow
  }
  return changes
}
