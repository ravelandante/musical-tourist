import { submissionSummary, timeLeft, type MemberSubmission } from '@/domain'
import type { Round } from '@/firebase/model'
import type { MemberWithId } from '@/session/useMembers'
import { useNow } from '@/session/useNow'
import { formatTime } from './format'

const STATE_LABEL: Record<MemberSubmission['state'], string> = {
  'on-time': '✓ on time',
  late: '⏰ late',
  pending: 'waiting',
}

/** The deadline, how long is left, and who has submitted (never what). */
export function RoundStatus({
  round,
  memberIds,
  members,
  tz,
}: {
  round: Round
  memberIds: string[]
  members: Map<string, MemberWithId> | null
  tz: string
}) {
  const now = useNow()
  const deadline = round.deadline.toDate()
  const left = timeLeft(deadline, now)
  const summary = submissionSummary(memberIds, round.submissionStatus)
  const done = summary.filter((s) => s.state !== 'pending').length

  return (
    <>
      <p>
        Deadline: <strong>{formatTime(deadline, tz)}</strong>
        <br />
        <span className="note">
          {left ? `Due in ${left}` : 'Deadline passed: late songs still count'}
        </span>
      </p>

      <h3 id="submitted-heading">
        Submitted: {done} / {summary.length}
      </h3>
      <ul className="submitted" aria-labelledby="submitted-heading">
        {summary.map(({ uid, state }) => (
          <li key={uid} data-state={state}>
            <span className="dot" style={{ background: members?.get(uid)?.colour }} />
            {members?.get(uid)?.displayName ?? '…'}
            <span className="state">{STATE_LABEL[state]}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
