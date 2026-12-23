import { useState } from 'react'
import { canSpin, homePhase } from '@/domain'
import { useActivity } from '@/session/useActivity'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'
import { useNow } from '@/session/useNow'
import { useRound } from '@/session/useRound'
import { ActionCard } from './ActionCard'
import { ActivityLog } from './ActivityLog'
import { countryLabel } from './format'
import { NextSpin } from './NextSpin'
import { Postcards } from './Postcards'
import { RerollPanel } from './RerollPanel'
import { RoundTicket } from './RoundTicket'
import { SpinLanding, type Landing } from './SpinLanding'
import { SubmitPanel } from './SubmitPanel'
import { usePageTitle } from './usePageTitle'

/** This Round: the round's ticket, the one thing to do now, then the postcards and the log. */
export function Home() {
  usePageTitle('This round')
  const { user, group } = useMember()
  const members = useMembers()
  const roundId = group.state.currentRoundId
  const round = useRound(roundId)
  const now = useNow(round?.deadline.toMillis())
  const activity = useActivity(roundId)
  const [landing, setLanding] = useState<Landing | null>(null)
  const name = (uid: string) => (uid === user.uid ? 'you' : (members?.get(uid)?.displayName ?? '…'))

  if (round === undefined) {
    return (
      <main id="main" tabIndex={-1} className="page">
        <p role="status">Loading…</p>
      </main>
    )
  }

  const input = {
    round: round && { ...round, deadline: round.deadline.toDate() },
    me: user.uid,
    nextSpinnerId: group.state.nextSpinnerId,
    memberIds: group.memberIds,
    now,
  }
  const phase = homePhase(input)

  // Your song belongs in the card while you submit or are checked in. Elsewhere it shows only
  // while you can still edit it, before its card is flipped.
  const submitted = !!round && user.uid in round.submissionStatus
  const showSong =
    phase.kind === 'submit' ||
    phase.kind === 'checked-in' ||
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
          reroll={
            round.spinnerId === user.uid && (
              <RerollPanel
                uid={user.uid}
                round={round}
                config={group.config}
                onRerolled={({ country, slices }) =>
                  setLanding({ id: Date.now(), kind: 'reroll', country, slices })
                }
              />
            )
          }
        />
      ) : (
        <h1>Ready for the first spin</h1>
      )}

      <ActionCard
        key={phase.kind}
        phase={phase}
        countryName={round ? countryLabel(round.country) : undefined}
        name={name}
        song={
          showSong &&
          round &&
          roundId && <SubmitPanel uid={user.uid} roundId={roundId} round={round} />
        }
      />

      {round && roundId && (
        <Postcards
          uid={user.uid}
          roundId={roundId}
          round={round}
          memberIds={group.memberIds}
          members={members}
          configCategories={group.config.ratingCategories}
        />
      )}

      {/* While the card above still has something to ask of the next spinner, their turn waits
          down here, clear of the postcards. */}
      {phase.kind !== 'spin' && canSpin(input) && (
        <div className="action-card next-spin">
          <NextSpin />
        </div>
      )}

      <footer className="round-footer">
        <ActivityLog entries={activity} members={members} />
      </footer>
    </main>
  )
}
