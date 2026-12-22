import { useState } from 'react'
import { Link } from 'react-router'
import { homePhase, previousRoundId } from '@/domain'
import { useActivity } from '@/session/useActivity'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'
import { useNow } from '@/session/useNow'
import { useRound } from '@/session/useRound'
import { ActionCard } from './ActionCard'
import { ActivityLog } from './ActivityLog'
import { countryLabel } from './format'
import { RatingPanel } from './RatingPanel'
import { RerollPanel } from './RerollPanel'
import { RevealPanel } from './RevealPanel'
import { RoundTicket } from './RoundTicket'
import { SpinLanding, type Landing } from './SpinLanding'
import { SpinPanel } from './SpinPanel'
import { SubmitPanel } from './SubmitPanel'
import { usePageTitle } from './usePageTitle'

/** This Round: the round's ticket, the one thing to do now, then the cards and the log. */
export function Home() {
  usePageTitle('This round')
  const { user, group } = useMember()
  const members = useMembers()
  const roundId = group.state.currentRoundId
  const round = useRound(roundId)
  const lastRound = useRound(previousRoundId(roundId))
  const now = useNow()
  const activity = useActivity(roundId)
  const [landing, setLanding] = useState<Landing | null>(null)
  const land = (kind: Landing['kind']) => (result: Omit<Landing, 'id' | 'kind'>) =>
    setLanding({ id: Date.now(), kind, country: result.country, slices: result.slices })
  const name = (uid: string) => (uid === user.uid ? 'you' : (members?.get(uid)?.displayName ?? '…'))

  if (round === undefined) {
    return (
      <main id="main" tabIndex={-1} className="page">
        <p role="status">Loading…</p>
      </main>
    )
  }

  const phase = homePhase({
    round: round && { ...round, deadline: round.deadline.toDate() },
    me: user.uid,
    nextSpinnerId: group.state.nextSpinnerId,
    memberIds: group.memberIds,
    now,
  })

  // Your song belongs in the card while you submit or are checked in. Elsewhere it shows only
  // when there's still something you can do with it: add it late before your spin, or edit it
  // before its card is flipped.
  const submitted = !!round && user.uid in round.submissionStatus
  const showSong =
    phase.kind === 'submit' ||
    phase.kind === 'checked-in' ||
    (phase.kind === 'spin' && !submitted) ||
    (phase.kind === 'present' && submitted && !!round && !(user.uid in round.flipped))

  return (
    <main id="main" tabIndex={-1} className="page">
      {landing && <SpinLanding landing={landing} onClose={() => setLanding(null)} />}

      {round ? (
        <RoundTicket
          round={round}
          memberIds={group.memberIds}
          members={members}
          nextSpinnerId={group.state.nextSpinnerId}
          tz={group.timezone}
        />
      ) : (
        <h1>Ready for the first spin</h1>
      )}

      <ActionCard
        key={phase.kind}
        phase={phase}
        countryName={round ? countryLabel(round.country) : undefined}
        deadline={round?.deadline.toDate()}
        name={name}
        spin={<SpinPanel uid={user.uid} group={group} onSpun={land('spin')} />}
        song={
          showSong &&
          round &&
          roundId && <SubmitPanel uid={user.uid} roundId={roundId} round={round} />
        }
        reroll={
          round?.spinnerId === user.uid && (
            <RerollPanel
              uid={user.uid}
              round={round}
              config={group.config}
              onRerolled={land('reroll')}
            />
          )
        }
      />

      {round && roundId && (
        <>
          <RevealPanel
            uid={user.uid}
            roundId={roundId}
            round={round}
            memberIds={group.memberIds}
            members={members}
          />
          <RatingPanel
            uid={user.uid}
            roundId={roundId}
            round={round}
            isCurrentRound
            memberIds={group.memberIds}
            members={members}
            configCategories={group.config.ratingCategories}
          />
        </>
      )}

      <footer className="round-footer">
        {lastRound && (
          <p>
            <Link to="/journal">
              Last round: {lastRound.number} · {countryLabel(lastRound.country)}
            </Link>
          </p>
        )}
        <ActivityLog entries={activity} members={members} />
      </footer>
    </main>
  )
}
