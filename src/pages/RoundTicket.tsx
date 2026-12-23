import type { ReactNode } from 'react'
import { countriesByCode } from '@/data/countries'
import { allCardsFlipped, roundMrz, submissionSummary, timeLeft } from '@/domain'
import type { Round } from '@/firebase/model'
import type { MemberWithId } from '@/session/useMembers'
import { useNow } from '@/session/useNow'
import { FieldLabel } from './FieldLabel'
import { countryLabel, formatTime } from './format'
import { MachineStrip } from './MachineStrip'
import { Stamp } from './Stamp'

const STATE_TEXT = { 'on-time': 'in', late: 'in, late', pending: 'not yet' } as const

/**
 * The round as a travel ticket, its fields numbered like a passport's: where to (the page's
 * heading), who spun it and the deadline; a stub of who's checked in; the turn order below;
 * and a machine-readable strip along the foot. A stamp lands on it once every
 * card is flipped, in place of the check-in count. A past round's ticket (in the Journal) is
 * always stamped, gives the deadline as a plain date and leaves out the turn order.
 */
export function RoundTicket({
  round,
  memberIds,
  members,
  nextSpinnerId,
  tz,
  past = false,
  reroll,
}: {
  round: Round
  memberIds: string[]
  members: Map<string, MemberWithId> | null
  nextSpinnerId?: string
  tz: string
  past?: boolean
  /** The spinner's re-roll, shown under who spun it. */
  reroll?: ReactNode
}) {
  const now = useNow()
  const country = countriesByCode.get(round.country)
  const deadline = round.deadline.toDate()
  const left = timeLeft(deadline, now)
  const summary = submissionSummary(memberIds, round.submissionStatus)
  const inCount = summary.filter((s) => s.state !== 'pending').length
  const visited = past || (inCount > 0 && allCardsFlipped(round))
  const name = (uid: string) => members?.get(uid)?.displayName ?? '…'
  const colour = (uid: string) => members?.get(uid)?.colour

  return (
    <section className="ticket" aria-labelledby="round-heading" data-visited={visited}>
      <div className="ticket-main">
        <p className="ticket-label ticket-number" aria-hidden="true">
          Round {round.number}
        </p>
        <p className="ticket-label" aria-hidden="true">
          <FieldLabel n={1}>Country</FieldLabel>
        </p>
        <h1 id="round-heading" className="ticket-title">
          <span className="visually-hidden">Round {round.number}: </span>
          {country && (
            <span className="ticket-flag" aria-hidden="true">
              {country.flag}
            </span>
          )}
          {country?.name ?? round.country}
        </h1>
        <p className="ticket-meta">
          <span className="ticket-label">
            <FieldLabel n={2}>Spun by</FieldLabel>
          </span>{' '}
          <span>
            {name(round.spinnerId)}
            {round.rerolls.length > 0 &&
              ` · re-rolled from ${round.rerolls.map(countryLabel).join(', ')}`}
          </span>
        </p>
        {reroll}
        <p className="ticket-deadline">
          <span className="ticket-label">
            <FieldLabel n={3}>Deadline</FieldLabel>
          </span>{' '}
          <span>{formatTime(deadline, tz)}</span>
          {!past && (
            <span className="note">
              {left ? `Due in ${left}` : 'Passed: late songs still count until the next spin'}
            </span>
          )}
        </p>
      </div>

      <div className="ticket-stub">
        {visited && (
          <div className="ticket-stamp">
            <Stamp
              country={round.country}
              roundNumber={round.number}
              date={round.spunAt.toDate()}
            />
            <span className="visually-hidden">Visited</span>
          </div>
        )}
        <p className="ticket-label" id="checkin-heading">
          <FieldLabel n={4}>Checked in</FieldLabel>
        </p>
        <p className="ticket-count">
          {inCount}
          <span aria-hidden="true"> / </span>
          <span className="visually-hidden"> of </span>
          {summary.length}
        </p>
        <ul className="checkins" aria-labelledby="checkin-heading">
          {summary.map(({ uid, state }) => (
            <li key={uid} data-state={state} title={`${name(uid)}: ${STATE_TEXT[state]}`}>
              <span
                className="checkin-dot"
                style={
                  state === 'pending' ? { borderColor: colour(uid) } : { background: colour(uid) }
                }
              />
              <span className="visually-hidden">
                {name(uid)}: {STATE_TEXT[state]}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {!past && (
        <div className="itinerary">
          <p className="ticket-label" id="turn-order-heading">
            <FieldLabel n={5}>Turn order</FieldLabel>
          </p>
          <ol aria-labelledby="turn-order-heading">
            {memberIds.map((uid) => {
              const role =
                uid === nextSpinnerId ? 'next' : uid === round.spinnerId ? 'spun' : undefined
              return (
                <li key={uid} data-role={role}>
                  <span className="dot" style={{ background: colour(uid) }} />
                  {name(uid)}
                  {role && (
                    <span className="itinerary-role">{role === 'next' ? 'next' : 'spun'}</span>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      )}

      <MachineStrip
        lines={roundMrz({
          number: round.number,
          countryCode: round.country,
          countryName: country?.name ?? '',
          spinnerName: name(round.spinnerId),
          spunAt: round.spunAt.toDate(),
          deadline,
          tz,
        })}
      />
    </section>
  )
}
