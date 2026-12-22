import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { countries } from '@/data/countries'
import { countryScores, routeOf, SCORE_STEPS, stepRange, type Route } from '@/domain'
import { useMapData } from '@/session/useMapData'
import { useMember } from '@/session/MemberContext'
import { CountryPanel } from './CountryPanel'
import { countryLabel } from './format'
import { reducedMotion } from './motion'
import { WorldMap } from './WorldMap'

/** The longest a leg of the route takes to play, and the longest the whole route takes. */
export const LEG_MS = 600
export const ROUTE_MS = 15_000

type View = 'ratings' | 'route'

/** The map page. Loaded on demand, since the map and its data are the heaviest part of the app. */
export default function MapPage() {
  const { group } = useMember()
  const currentRoundId = group.state.currentRoundId
  const data = useMapData(currentRoundId)
  const [selected, setSelected] = useState<string | null>(null)
  const [view, setView] = useState<View>('ratings')
  // The legs drawn so far while the route plays; null when it isn't playing.
  const [playing, setPlaying] = useState<number | null>(null)

  const scores = data ? countryScores(data.rounds, data.ratingsByRound) : undefined
  const current = data?.rounds.find(([id]) => id === currentRoundId)?.[1].country ?? null
  const route = data ? routeOf(data.rounds, currentRoundId) : undefined
  const legCount = route?.legs.length ?? 0
  const legMs = Math.min(LEG_MS, ROUTE_MS / Math.max(1, legCount))

  useEffect(() => {
    if (playing === null) return
    const timer = setTimeout(
      () => setPlaying((n) => (n === null || n + 1 >= legCount ? null : n + 1)),
      legMs,
    )
    return () => clearTimeout(timer)
  }, [playing, legCount, legMs])

  const show = (next: View) => {
    setView(next)
    setPlaying(null)
  }

  return (
    <main className="page page-wide">
      <p>
        <Link to="/">← This round</Link>
      </p>
      <h1>Map</h1>
      <div className="map-views">
        <div role="group" aria-label="View" className="segmented">
          {(['ratings', 'route'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => show(v)}>
              {v === 'ratings' ? 'Ratings' : 'Route'}
            </button>
          ))}
        </div>
        {view === 'route' &&
          !reducedMotion() &&
          (playing === null ? (
            <button type="button" disabled={legCount === 0} onClick={() => setPlaying(0)}>
              ▶ Play route
            </button>
          ) : (
            <button type="button" onClick={() => setPlaying(null)}>
              ■ Stop
            </button>
          ))}
      </div>
      <WorldMap
        scores={scores}
        current={current}
        selected={selected}
        onSelect={(code) => setSelected((prev) => (prev === code ? null : code))}
        route={view === 'route' ? route : undefined}
        legsShown={playing ?? undefined}
      />
      <div className="map-summary">
        <p role="status">
          {scores ? `${scores.size} of ${countries.length} places visited` : 'Loading the rounds…'}
        </p>
        {view === 'ratings' ? <Legend /> : route && <RouteList route={route} />}
      </div>
      {selected && data ? (
        <CountryPanel code={selected} rounds={data.rounds} onClose={() => setSelected(null)} />
      ) : (
        <p className="note">Tap a country to see its songs.</p>
      )}
    </main>
  )
}

/** The route in words: on screen when there's none yet, otherwise for screen readers. */
function RouteList({ route }: { route: Route }) {
  if (route.places.length === 0) {
    return <p className="note">The route starts at the first spin.</p>
  }
  return (
    <ol className="visually-hidden" aria-label="Route">
      {route.places.map((p) => (
        <li key={p.code}>
          {p.numbers.length > 1 ? 'Rounds' : 'Round'} {p.numbers.join(', ')}: {countryLabel(p.code)}
          {p.current && ' (this round)'}
        </li>
      ))}
    </ol>
  )
}

function Legend() {
  const steps = Array.from({ length: SCORE_STEPS }, (_, i) => i + 1)
  return (
    <ul className="map-legend" aria-label="Key">
      <li>
        <span className="scale" aria-hidden>
          {steps.map((step) => (
            <span
              key={step}
              className="swatch-box"
              data-step={step}
              title={stepRange(step)
                .map((n) => n.toFixed(1))
                .join('–')}
            />
          ))}
        </span>
        1 to 5 stars
      </li>
      <li>
        <span className="swatch-box" data-status="unrated" aria-hidden />
        Played, not rated yet
      </li>
      <li>
        <span className="swatch-box" data-current="true" aria-hidden />
        This round
      </li>
      <li>
        <span className="swatch-box" aria-hidden />
        Not visited
      </li>
    </ul>
  )
}
