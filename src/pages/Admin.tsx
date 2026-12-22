import { spinUnlocked } from '@/domain'
import { isAdmin, type Round } from '@/firebase/model'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'
import { useNow } from '@/session/useNow'
import { useRound } from '@/session/useRound'
import { DeadlineControl } from './DeadlineControl'
import { countryLabel, formatTime } from './format'
import { NextSpinnerControl } from './NextSpinnerControl'
import { RevealControl } from './RevealControl'
import { usePageTitle } from './usePageTitle'
import { VoidControl } from './VoidControl'

/**
 * Admin: where admins correct the current round. Its state, and the controls
 * (roadmap steps 30–33). The rules, not this page, are what stop anyone else.
 */
export function Admin() {
  usePageTitle('Admin')
  const { user, group } = useMember()
  const members = useMembers()
  const round = useRound(group.state.currentRoundId)
  const now = useNow()
  const name = (uid: string) => members?.get(uid)?.displayName ?? '…'

  if (!isAdmin(group, user.uid)) {
    return (
      <main id="main" tabIndex={-1} className="page">
        <h1>Admin</h1>
        <p>This page is only for the group's admins.</p>
      </main>
    )
  }

  return (
    <main id="main" tabIndex={-1} className="page">
      <h1>Admin</h1>
      <p className="note">Corrections to the current round. Every change goes in its log.</p>

      <section aria-labelledby="admin-round-heading">
        <h2 id="admin-round-heading">Current round</h2>
        {round === undefined ? (
          <p role="status">Loading…</p>
        ) : round === null ? (
          <p>No round yet: nobody has spun.</p>
        ) : (
          <>
            <RoundFacts
              round={round}
              name={name}
              tz={group.timezone}
              unlocked={spinUnlocked({ ...round, deadline: round.deadline.toDate() }, now)}
            />
            {group.state.currentRoundId && (
              <RevealControl
                uid={user.uid}
                roundId={group.state.currentRoundId}
                round={round}
                memberIds={group.memberIds}
                name={name}
              />
            )}
            {group.state.currentRoundId && (
              <DeadlineControl
                key={round.deadline.toMillis()}
                uid={user.uid}
                roundId={group.state.currentRoundId}
                round={round}
                tz={group.timezone}
                name={name}
              />
            )}
            {group.state.currentRoundId && (
              <VoidControl
                key={group.state.currentRoundId}
                uid={user.uid}
                roundId={group.state.currentRoundId}
                round={round}
                state={group.state}
                name={name}
              />
            )}
          </>
        )}
      </section>

      <section aria-labelledby="admin-turn-heading">
        <h2 id="admin-turn-heading">Turns</h2>
        <dl className="facts">
          <dt>Next spinner</dt>
          <dd>{name(group.state.nextSpinnerId)}</dd>
        </dl>
        <NextSpinnerControl
          uid={user.uid}
          memberIds={group.memberIds}
          nextSpinnerId={group.state.nextSpinnerId}
          name={name}
        />
      </section>
    </main>
  )
}

function RoundFacts({
  round,
  name,
  tz,
  unlocked,
}: {
  round: Round
  name: (uid: string) => string
  tz: string
  unlocked: boolean
}) {
  const submitted = Object.keys(round.submissionStatus)
  const flipped = submitted.filter((uid) => round.flipped[uid]).length
  return (
    <dl className="facts">
      <dt>Round</dt>
      <dd>
        {round.number}: {countryLabel(round.country)}
      </dd>
      <dt>Spun by</dt>
      <dd>
        {name(round.spinnerId)}, {formatTime(round.spunAt.toDate(), tz)}
      </dd>
      <dt>Deadline</dt>
      <dd>{formatTime(round.deadline.toDate(), tz)}</dd>
      <dt>Cards flipped</dt>
      <dd>
        {flipped} / {submitted.length}
      </dd>
      <dt>Ratings</dt>
      <dd>{round.ratingsRevealed ? 'Revealed' : 'Hidden'}</dd>
      <dt>Next spin</dt>
      <dd>{unlocked ? 'Unlocked' : 'Locked'}</dd>
    </dl>
  )
}
