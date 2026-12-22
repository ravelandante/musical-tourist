import { useState } from 'react'
import { Link } from 'react-router'
import { countries } from '@/data/countries'
import { countryScores, SCORE_STEPS, stepRange } from '@/domain'
import { useMapData } from '@/session/useMapData'
import { useMember } from '@/session/MemberContext'
import { CountryPanel } from './CountryPanel'
import { WorldMap } from './WorldMap'

/** The map page. Loaded on demand, since the map and its data are the heaviest part of the app. */
export default function MapPage() {
  const { group } = useMember()
  const currentRoundId = group.state.currentRoundId
  const data = useMapData(currentRoundId)
  const [selected, setSelected] = useState<string | null>(null)

  const scores = data ? countryScores(data.rounds, data.ratingsByRound) : undefined
  const current = data?.rounds.find(([id]) => id === currentRoundId)?.[1].country ?? null

  return (
    <main className="page page-wide">
      <p>
        <Link to="/">← This round</Link>
      </p>
      <h1>Map</h1>
      <WorldMap
        scores={scores}
        current={current}
        selected={selected}
        onSelect={(code) => setSelected((prev) => (prev === code ? null : code))}
      />
      <div className="map-summary">
        <p role="status">
          {scores ? `${scores.size} of ${countries.length} places visited` : 'Loading the rounds…'}
        </p>
        <Legend />
      </div>
      {selected && data ? (
        <CountryPanel code={selected} rounds={data.rounds} onClose={() => setSelected(null)} />
      ) : (
        <p className="note">Tap a country to see its songs.</p>
      )}
    </main>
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
