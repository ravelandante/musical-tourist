import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { roundsIn } from '@/domain'
import type { Round } from '@/firebase/model'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'
import { countryLabel } from './format'
import { RoundDetail } from './RoundSongs'
import { Stamp } from './Stamp'

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

/**
 * A tapped place: every finished round played there, with its songs, players, notes, ratings and
 * spinner. The current round only gets a link, since its songs and ratings aren't all out yet.
 */
export function CountryPanel(props: {
  code: string
  /** Every round, oldest first. */
  rounds: [string, Round][]
  onClose: () => void
}) {
  const { code, rounds, onClose } = props
  const { group } = useMember()
  const members = useMembers()
  const { past, current } = roundsIn(rounds, code, group.state.currentRoundId)
  const headingId = `country-${code}`
  const heading = useRef<HTMLHeadingElement>(null)
  // Announces the place, without scrolling the page under the map.
  useEffect(() => heading.current?.focus({ preventScroll: true }), [code])

  return (
    <section className="country-panel" aria-labelledby={headingId}>
      <div className="country-panel-head">
        <h2 id={headingId} ref={heading} tabIndex={-1}>
          {countryLabel(code)}
        </h2>
        <button type="button" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      {current && (
        <p>
          This round's country. <Link to="/">See this round →</Link>
        </p>
      )}
      {past.length === 0 && !current && <p className="note">Not visited yet.</p>}
      {past.map(([id, round]) => (
        <article key={id} className="archive-round" aria-label={`Round ${round.number}`}>
          <div className="archive-round-head">
            <h3>
              <Link to={`/journal/${round.number}`}>Round {round.number}</Link> · spun by{' '}
              {members?.get(round.spinnerId)?.displayName ?? '…'} ·{' '}
              {round.spunAt.toDate().toLocaleDateString(undefined, DATE)}
            </h3>
            <Stamp country={code} roundNumber={round.number} date={round.spunAt.toDate()} />
          </div>
          <RoundDetail roundId={id} round={round} memberIds={group.memberIds} members={members} />
        </article>
      ))}
    </section>
  )
}
