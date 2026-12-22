export type SubmissionStatus = 'on-time' | 'late' | 'missed' | 'pending'

/**
 * - on time: submitted at or before the deadline
 * - late: after the deadline, before the next spin
 * - missed: nothing by the next spin
 * - pending: nothing yet, and the next spin hasn't happened
 *
 * `nextSpinAt` is null while the round is still current.
 */
export function submissionStatus(
  submittedAt: Date | null,
  deadline: Date,
  nextSpinAt: Date | null,
): SubmissionStatus {
  if (submittedAt && (!nextSpinAt || submittedAt.getTime() < nextSpinAt.getTime())) {
    return submittedAt.getTime() <= deadline.getTime() ? 'on-time' : 'late'
  }
  return nextSpinAt ? 'missed' : 'pending'
}
