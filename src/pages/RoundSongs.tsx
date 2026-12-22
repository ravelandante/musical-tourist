import type { CSSProperties } from 'react'
import { categoryScore, roundOutcome, songScore, type MemberOutcome } from '@/domain'
import type { Rating, Round } from '@/firebase/model'
import { useFlippedSubmissions } from '@/session/useFlippedSubmissions'
import { useMember } from '@/session/MemberContext'
import type { MemberWithId } from '@/session/useMembers'
import { useRatings } from '@/session/useRatings'
import { SongDetails } from './SongDetails'

export type Members = Map<string, MemberWithId> | null

/**
 * A finished round's songs, each with its scores, and who missed it. Shared by the Archive and
 * the map's country panel. Only for closed rounds: their songs and ratings can all be read.
 */
export function RoundDetail({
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
    <article
      className="card"
      data-flipped
      aria-label={`${name}'s song`}
      style={{ '--member': member?.colour } as CSSProperties}
    >
      <p className="card-owner">
        <span className="dot" />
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
