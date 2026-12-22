import { Link } from 'react-router'
import { countriesByCode } from '@/data/countries'
import { isRoundDone } from '@/domain'
import type { Round } from '@/firebase/model'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'
import { useRound } from '@/session/useRound'
import { formatTime } from './format'
import { SpinPanel } from './SpinPanel'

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
            <CurrentRound round={round} spinner={name(round.spinnerId)} tz={group.timezone} />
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

function CurrentRound({ round, spinner, tz }: { round: Round; spinner: string; tz: string }) {
  const country = countriesByCode.get(round.country)
  return (
    <section aria-labelledby="round-heading">
      <h2 id="round-heading">
        Round {round.number}: {country?.flag} {country?.name ?? round.country}
      </h2>
      <p>
        Spun by {spinner}. Deadline: <strong>{formatTime(round.deadline.toDate(), tz)}</strong>
      </p>
    </section>
  )
}
