import { useState } from 'react'
import type { Round } from '@/firebase/model'
import { useArchive } from '@/session/useArchive'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'
import { countryLabel } from './format'
import { RoundDetail, type Members } from './RoundSongs'
import { Stamp } from './Stamp'
import { usePageTitle } from './usePageTitle'

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

/** Every finished round, newest first. Each opens to its songs and scores. */
export function Archive() {
  usePageTitle('Journal')
  const { group } = useMember()
  const members = useMembers()
  const rounds = useArchive(group.state.currentRoundId)

  return (
    <main id="main" tabIndex={-1} className="page">
      <h1>Journal</h1>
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
        <Stamp country={round.country} roundNumber={round.number} date={round.spunAt.toDate()} />
        <span>
          Round {round.number} · {countryLabel(round.country)} · spun by {spinner} ·{' '}
          {round.spunAt.toDate().toLocaleDateString(undefined, DATE)}
        </span>
      </summary>
      {open && <RoundDetail {...props} />}
    </details>
  )
}
