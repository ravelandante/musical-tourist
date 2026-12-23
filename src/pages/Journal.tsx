import { Link } from 'react-router'
import { bySeason } from '@/domain'
import { useArchive } from '@/session/useArchive'
import { useMember } from '@/session/MemberContext'
import { countryLabel } from './format'
import { Stamp } from './Stamp'
import { stampOf, useTransitionClick } from './transition'
import { usePageTitle } from './usePageTitle'

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

/** Every finished round as a passport stamp, by season, newest first. Each opens its round page. */
export function Journal() {
  usePageTitle('Journal')
  const { group } = useMember()
  const rounds = useArchive(group.state.currentRoundId)
  const transition = useTransitionClick()

  return (
    <main id="main" tabIndex={-1} className="page">
      <h1>Journal</h1>
      {rounds === undefined ? (
        <p role="status">Loading…</p>
      ) : rounds.length === 0 ? (
        <p>No finished rounds yet. A round lands here once the next country is spun.</p>
      ) : (
        bySeason(rounds).map(({ season, rounds }) => (
          <section key={season} className="journal-season" aria-labelledby={`season-${season}`}>
            <h2 id={`season-${season}`}>{season}</h2>
            <ul className="journal-stamps">
              {rounds.map(([id, round]) => (
                <li key={id}>
                  <Link
                    to={`/journal/${round.number}`}
                    className="journal-stamp"
                    data-round={round.number}
                    onClick={transition(`/journal/${round.number}`, {
                      morph: { from: stampOf(round.number), to: '.ticket' },
                    })}
                  >
                    <Stamp
                      country={round.country}
                      roundNumber={round.number}
                      date={round.spunAt.toDate()}
                    />
                    <span className="journal-stamp-label">
                      Round {round.number} · {countryLabel(round.country)}
                      <span className="note">
                        {round.spunAt.toDate().toLocaleDateString(undefined, DATE)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </main>
  )
}
