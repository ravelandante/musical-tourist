import { roundOutcome, type MemberOutcome } from '@/domain'
import type { Round } from '@/firebase/model'
import type { MemberWithId } from '@/session/useMembers'
import { countryLabel } from './format'

const STATE_LABEL: Record<MemberOutcome['state'], string> = {
  'on-time': '✓ on time',
  late: '⏰ late',
  missed: '✗ missed',
}

/** A quick look at how everyone did in the round the last spin closed (the full round is in the archive). */
export function LastRound({
  round,
  memberIds,
  members,
}: {
  round: Round
  memberIds: string[]
  members: Map<string, MemberWithId> | null
}) {
  const outcome = roundOutcome(memberIds, round.submissionStatus, round.spunAt.toDate(), (uid) =>
    members?.get(uid)?.joinedAt?.toDate(),
  )

  return (
    <section aria-labelledby="last-round-heading">
      <h3 id="last-round-heading">
        Last round: {round.number}, {countryLabel(round.country)}
      </h3>
      <ul className="submitted" aria-labelledby="last-round-heading">
        {outcome.map(({ uid, state }) => (
          <li key={uid} data-state={state}>
            <span className="dot" style={{ background: members?.get(uid)?.colour }} />
            {members?.get(uid)?.displayName ?? '…'}
            <span className="state">{STATE_LABEL[state]}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
