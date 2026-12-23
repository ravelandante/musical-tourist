import { Link, Navigate, useParams } from 'react-router'
import { roundOutcome, type MemberOutcome } from '@/domain'
import type { Round } from '@/firebase/model'
import { useActivity } from '@/session/useActivity'
import { useMember } from '@/session/MemberContext'
import { useMembers, type MemberWithId } from '@/session/useMembers'
import { useRound } from '@/session/useRound'
import { ActivityLog } from './ActivityLog'
import { countryLabel, listNames } from './format'
import { Postcards } from './Postcards'
import { RoundTicket } from './RoundTicket'
import { stampOf, useTransitionClick } from './transition'
import { usePageTitle } from './usePageTitle'

const STATES: [MemberOutcome['state'], string][] = [
  ['on-time', 'On time'],
  ['late', 'Late'],
  ['missed', 'Missed'],
]

/** A finished round's page: its ticket, its postcards with their scores, who made it, its log. */
export function JournalRound() {
  const { n = '' } = useParams()
  const { group } = useMember()
  // Round ids are their numbers.
  const roundId = /^[1-9]\d*$/.test(n) ? n : null
  const current = roundId !== null && roundId === group.state.currentRoundId
  const round = useRound(current ? null : roundId)

  if (current) return <Navigate to="/" replace />
  if (round === undefined) {
    return (
      <main id="main" tabIndex={-1} className="page">
        <p role="status">Loading…</p>
      </main>
    )
  }
  if (round === null || roundId === null) return <NoRound n={n} />
  return <RoundPage roundId={roundId} round={round} />
}

function NoRound({ n }: { n: string }) {
  usePageTitle('Journal')
  return (
    <main id="main" tabIndex={-1} className="page">
      <BackLink />
      <h1>No round {n}</h1>
      <p>
        There&apos;s no finished round with that number. <Link to="/journal">See the Journal</Link>
      </p>
    </main>
  )
}

function RoundPage({ roundId, round }: { roundId: string; round: Round }) {
  const { user, group } = useMember()
  const members = useMembers()
  const activity = useActivity(roundId)
  usePageTitle(`Round ${round.number} · ${countryLabel(round.country)}`)
  const empty = Object.keys(round.submissionStatus).length === 0

  return (
    <main id="main" tabIndex={-1} className="page">
      <BackLink round={round.number} />
      <RoundTicket
        round={round}
        memberIds={group.memberIds}
        members={members}
        tz={group.timezone}
        past
      />
      <Outcome round={round} memberIds={group.memberIds} members={members} />
      {empty ? (
        <p>No songs this round.</p>
      ) : (
        <Postcards
          uid={user.uid}
          roundId={roundId}
          round={round}
          memberIds={group.memberIds}
          members={members}
          configCategories={group.config.ratingCategories}
          closed
        />
      )}
      <footer className="round-footer">
        <ActivityLog entries={activity} members={members} />
      </footer>
    </main>
  )
}

/** Who was on time, late or missed it: one short line. */
function Outcome({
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
  const name = (uid: string) => members?.get(uid)?.displayName ?? '…'
  const parts = STATES.map(([state, label]) => {
    const uids = outcome.filter((o) => o.state === state).map((o) => o.uid)
    return uids.length > 0 && `${label}: ${listNames(uids.map(name))}`
  }).filter(Boolean)
  if (parts.length === 0) return null
  return <p className="journal-outcome">{parts.join(' · ')}</p>
}

/** Back to the Journal; from a round's page, its ticket shrinks back into its stamp. */
function BackLink({ round }: { round?: number }) {
  const transition = useTransitionClick()
  const morph = round === undefined ? undefined : { from: '.ticket', to: stampOf(round) }
  return (
    <p className="back-link">
      <Link to="/journal" onClick={transition('/journal', { morph })}>
        ← Journal
      </Link>
    </p>
  )
}
