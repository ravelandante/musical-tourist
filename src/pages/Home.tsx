import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { countriesByCode } from '@/data/countries'
import { isRoundDone } from '@/domain'
import type { Round } from '@/firebase/model'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'
import { useRound } from '@/session/useRound'
import { formatTime } from './format'
import { RerollPanel } from './RerollPanel'
import { SpinPanel } from './SpinPanel'
import { SubmitPanel } from './SubmitPanel'

/** Rough until the This Round page (roadmap step 11). */
export function Home() {
  const { user, group } = useMember()
  const members = useMembers()
  const round = useRound(group.state.currentRoundId)
  const me = members?.get(user.uid)
  const name = (uid: string) => members?.get(uid)?.displayName ?? '…'

  const nextSpinner = group.state.nextSpinnerId
  const canMoveOn = round === null || (round !== undefined && isRoundDone(round))

  return (
    <main className="page">
      <h1>Hi {me?.displayName ?? user.displayName}</h1>

      {round === undefined ? (
        <p role="status">Loading…</p>
      ) : (
        <>
          {round && (
            <CurrentRound round={round} spinner={name(round.spinnerId)} tz={group.timezone}>
              {round.spinnerId === user.uid && (
                <RerollPanel uid={user.uid} round={round} config={group.config} />
              )}
              {group.state.currentRoundId && (
                <SubmitPanel uid={user.uid} roundId={group.state.currentRoundId} round={round} />
              )}
            </CurrentRound>
          )}
          {canMoveOn &&
            (nextSpinner === user.uid ? (
              <SpinPanel uid={user.uid} group={group} />
            ) : (
              <p>
                Waiting for <strong>{name(nextSpinner)}</strong> to spin.
              </p>
            ))}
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
        <Link to="/profile">Profile & invites</Link>
      </p>
    </main>
  )
}

const countryLabel = (code: string) => {
  const country = countriesByCode.get(code)
  return country ? `${country.flag} ${country.name}` : code
}

function CurrentRound({
  round,
  spinner,
  tz,
  children,
}: {
  round: Round
  spinner: string
  tz: string
  children?: ReactNode
}) {
  return (
    <section aria-labelledby="round-heading">
      <h2 id="round-heading">
        Round {round.number}: {countryLabel(round.country)}
      </h2>
      <p>
        Spun by {spinner}. Deadline: <strong>{formatTime(round.deadline.toDate(), tz)}</strong>
      </p>
      {round.rerolls.length > 0 && (
        <p className="note">Re-rolled from {round.rerolls.map(countryLabel).join(', ')}</p>
      )}
      {children}
    </section>
  )
}
