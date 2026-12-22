import { useState } from 'react'
import { Link } from 'react-router'
import type { Round } from '@/firebase/model'
import { useArchive } from '@/session/useArchive'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'
import { countryLabel } from './format'
import { RoundDetail, type Members } from './RoundSongs'

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

/** Every finished round, newest first. Each opens to its songs and scores. */
export function Archive() {
  const { group } = useMember()
  const members = useMembers()
  const rounds = useArchive(group.state.currentRoundId)

  return (
    <main className="page">
      <p>
        <Link to="/">← This round</Link>
      </p>
      <h1>Archive</h1>
      {rounds === undefined ? (
        <p role="status">Loading…</p>
      ) : rounds.length === 0 ? (
        <p>No finished rounds yet. A round lands here once the next country is spun.</p>
      ) : (
        <ul className="archive">
          {rounds.map(([id, round]) => (
            <li key={id}>
              <ArchiveRound
                roundId={id}
                round={round}
                memberIds={group.memberIds}
                members={members}
              />
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

/** One round's line; its songs and ratings only load once it's opened. */
export function ArchiveRound(props: {
  roundId: string
  round: Round
  memberIds: string[]
  members: Members
}) {
  const { round, members } = props
  const [open, setOpen] = useState(false)
  const spinner = members?.get(round.spinnerId)?.displayName ?? '…'

  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        Round {round.number} · {countryLabel(round.country)} · spun by {spinner} ·{' '}
        {round.spunAt.toDate().toLocaleDateString(undefined, DATE)}
      </summary>
      {open && <RoundDetail {...props} />}
    </details>
  )
}
