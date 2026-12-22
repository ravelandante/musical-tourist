import { useState } from 'react'
import { Link } from 'react-router'
import { categoryScore, roundOutcome, songScore, type MemberOutcome } from '@/domain'
import type { Rating, Round } from '@/firebase/model'
import { useArchive } from '@/session/useArchive'
import { useFlippedSubmissions } from '@/session/useFlippedSubmissions'
import { useMember } from '@/session/MemberContext'
import { useMembers, type MemberWithId } from '@/session/useMembers'
import { useRatings } from '@/session/useRatings'
import { countryLabel } from './format'
import { SongDetails } from './SongDetails'

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

type Members = Map<string, MemberWithId> | null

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

function RoundDetail({
  roundId,
  round,
  memberIds,
  members,
}: {
  roundId: string
  round: Round
  memberIds: string[]
  members: Members
}) {
  const { user } = useMember()
  const outcome = roundOutcome(memberIds, round.submissionStatus, round.spunAt.toDate(), (uid) =>
    members?.get(uid)?.joinedAt?.toDate(),
  )
  const submitted = outcome.filter((o) => o.state !== 'missed')
  const missed = outcome.filter((o) => o.state === 'missed')
  const songs = useFlippedSubmissions(
    roundId,
    submitted.map((o) => o.uid),
  )
  // A past round's ratings can always be read (the rules allow it once the round has closed).
  const ratings = useRatings(roundId, user.uid, true)
  const all = ratings.all ? [...ratings.all.values()] : null
  const name = (uid: string) => members?.get(uid)?.displayName ?? '…'

  return (
    <div className="archive-round">
      {submitted.length === 0 && <p>No songs this round.</p>}
      {submitted.map((o) => (
        <ArchiveSong key={o.uid} outcome={o} members={members} ratings={all}>
          {songs.get(o.uid) ? (
            <SongDetails song={songs.get(o.uid)!} />
          ) : (
            <p role="status">Loading…</p>
          )}
        </ArchiveSong>
      ))}
      {missed.length > 0 && (
        <p className="note">Missed: {missed.map((o) => name(o.uid)).join(', ')}</p>
      )}
    </div>
  )
}

function ArchiveSong({
  outcome,
  members,
  ratings,
  children,
}: {
  outcome: MemberOutcome
  members: Members
  ratings: Rating[] | null
  children: React.ReactNode
}) {
  const member = members?.get(outcome.uid)
  const name = member?.displayName ?? '…'
  const score = ratings && songScore(ratings, outcome.uid)
  const categories = ratings?.find((r) => r.scores[outcome.uid])?.categoriesSnapshot ?? []

  return (
    <article className="card" aria-label={`${name}'s song`} style={{ borderColor: member?.colour }}>
      <p className="card-owner">
        <span className="dot" style={{ background: member?.colour }} />
        {name}
        {outcome.state === 'late' && <span className="state">⏰ late</span>}
      </p>
      {children}
      {ratings &&
        (score === null ? (
          <p className="note">No ratings</p>
        ) : (
          <p className="scores">
            <strong>{score.toFixed(1)} ★</strong>
            {categories.map((c) => {
              const s = categoryScore(ratings, outcome.uid, c.id)
              return (
                s !== null && (
                  <span key={c.id}>
                    {' · '}
                    {c.label} {s.toFixed(1)}
                  </span>
                )
              )
            })}
          </p>
        ))}
    </article>
  )
}
