import { useState } from 'react'
import { Link } from 'react-router'
import { previousRoundId, spinUnlocked } from '@/domain'
import { useActivity } from '@/session/useActivity'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'
import { useNow } from '@/session/useNow'
import { useRound } from '@/session/useRound'
import { ActivityLog } from './ActivityLog'
import { countryLabel } from './format'
import { LastRound } from './LastRound'
import { RatingPanel } from './RatingPanel'
import { RerollPanel } from './RerollPanel'
import { RevealPanel } from './RevealPanel'
import { RoundStatus } from './RoundStatus'
import { SpinLanding, type Landing } from './SpinLanding'
import { SpinLockNote } from './SpinLockNote'
import { SpinPanel } from './SpinPanel'
import { SubmitPanel } from './SubmitPanel'

/** This Round: the current round, your song, and the next spin when it's time. */
export function Home() {
  const { user, group } = useMember()
  const members = useMembers()
  const round = useRound(group.state.currentRoundId)
  const lastRound = useRound(previousRoundId(group.state.currentRoundId))
  const now = useNow()
  const activity = useActivity(group.state.currentRoundId)
  const [landing, setLanding] = useState<Landing | null>(null)
  const land = (kind: Landing['kind']) => (result: Omit<Landing, 'id' | 'kind'>) =>
    setLanding({ id: Date.now(), kind, country: result.country, slices: result.slices })
  const me = members?.get(user.uid)
  const name = (uid: string) => members?.get(uid)?.displayName ?? '…'

  const nextSpinner = group.state.nextSpinnerId
  const canMoveOn =
    round === null ||
    (round !== undefined && spinUnlocked({ ...round, deadline: round.deadline.toDate() }, now))

  return (
    <main className="page">
      {landing && <SpinLanding landing={landing} onClose={() => setLanding(null)} />}
      <h1>Hi {me?.displayName ?? user.displayName}</h1>

      {round === undefined ? (
        <p role="status">Loading…</p>
      ) : (
        <>
          {round && (
            <section aria-labelledby="round-heading">
              <h2 id="round-heading">
                Round {round.number}: {countryLabel(round.country)}
              </h2>
              <p className="note">
                Spun by {name(round.spinnerId)}
                {round.rerolls.length > 0 &&
                  `, re-rolled from ${round.rerolls.map(countryLabel).join(', ')}`}
              </p>
              <RoundStatus
                round={round}
                memberIds={group.memberIds}
                members={members}
                tz={group.timezone}
              />
              {group.state.currentRoundId && (
                <>
                  <SubmitPanel uid={user.uid} roundId={group.state.currentRoundId} round={round} />
                  <RevealPanel
                    uid={user.uid}
                    roundId={group.state.currentRoundId}
                    round={round}
                    memberIds={group.memberIds}
                    members={members}
                  />
                  <RatingPanel
                    uid={user.uid}
                    roundId={group.state.currentRoundId}
                    round={round}
                    isCurrentRound
                    memberIds={group.memberIds}
                    members={members}
                    configCategories={group.config.ratingCategories}
                  />
                </>
              )}
              {round.spinnerId === user.uid && (
                <RerollPanel
                  uid={user.uid}
                  round={round}
                  config={group.config}
                  onRerolled={land('reroll')}
                />
              )}
              <ActivityLog entries={activity} members={members} />
            </section>
          )}
          {round && (
            <SpinLockNote
              round={round}
              nextSpinner={nextSpinner === user.uid ? 'you' : name(nextSpinner)}
            />
          )}
          {canMoveOn &&
            (nextSpinner === user.uid ? (
              <SpinPanel uid={user.uid} group={group} onSpun={land('spin')} />
            ) : (
              <p>
                Waiting for <strong>{name(nextSpinner)}</strong> to spin.
              </p>
            ))}
          {lastRound && (
            <LastRound round={lastRound} memberIds={group.memberIds} members={members} />
          )}
        </>
      )}

      <h2>Turn order</h2>
      <ol className="members">
        {group.memberIds.map((uid) => (
          <li key={uid}>
            <span className="dot" style={{ background: members?.get(uid)?.colour }} />
            {name(uid)}
          </li>
        ))}
      </ol>
      <p>
        <Link to="/map">Map</Link> · <Link to="/archive">Archive</Link> ·{' '}
        <Link to="/stats">Stats</Link> · <Link to="/profile">Profile & invites</Link>
      </p>
    </main>
  )
}
