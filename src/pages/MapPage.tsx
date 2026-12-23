import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { countries } from '@/data/countries'
import { countryScores, coverage, routeOf, SCORE_STEPS, stepRange, type Route } from '@/domain'
import { useMapData } from '@/session/useMapData'
import { useMember } from '@/session/MemberContext'
import { CountryPanel } from './CountryPanel'
import { countryLabel } from './format'
import { reducedMotion } from './motion'
import { WorldMap, type Facing } from './WorldMap'
import { usePageTitle } from './usePageTitle'

/** The longest a leg of the route takes to play, and the longest the whole route takes. */
export const LEG_MS = 600
export const ROUTE_MS = 15_000

type View = 'ratings' | 'route'

/**
 * The map page: the globe, with its controls floating over it and a tapped place in a
 * sheet (phones) or a drawer (laptops). Loaded on demand, since the map and its data are the
 * heaviest part of the app.
 */
export default function MapPage() {
  usePageTitle('Map')
  const { group } = useMember()
  const currentRoundId = group.state.currentRoundId
  const data = useMapData(currentRoundId)
  const [selected, setSelected] = useState<string | null>(null)
  const [view, setView] = useState<View>('ratings')
  // Where the globe was last asked to turn; the reader can spin it away again.
  const [facing, setFacing] = useState<Facing | null>(null)
  const [keyOpen, setKeyOpen] = useState(false)
  // The legs drawn so far while the route plays; null when it isn't playing.
  const [playing, setPlaying] = useState<number | null>(null)
  const mapBox = useRef<HTMLDivElement>(null)
  const keyButton = useRef<HTMLButtonElement>(null)

  const scores = data ? countryScores(data.rounds, data.ratingsByRound) : undefined
  const covered = data
    ? coverage(
        data.rounds.map(([, r]) => r),
        countries,
      )
    : undefined
  const current = data?.rounds.find(([id]) => id === currentRoundId)?.[1].country ?? null
  const route = data ? routeOf(data.rounds, currentRoundId) : undefined
  const legCount = route?.legs.length ?? 0
  // Where the next leg to be drawn leads.
  const nextStop = playing === null ? undefined : route?.legs[playing]?.to
  const legMs = Math.min(LEG_MS, ROUTE_MS / Math.max(1, legCount))

  useEffect(() => {
    if (playing === null) return
    const timer = setTimeout(() => {
      // The globe turns with the leg that starts drawing now.
      if (nextStop) setFacing({ code: nextStop, ms: legMs })
      setPlaying(playing + 1 >= legCount ? null : playing + 1)
    }, legMs)
    return () => clearTimeout(timer)
  }, [playing, nextStop, legCount, legMs])

  const play = () => {
    if (!route) return
    setFacing({ code: route.places[0].code, ms: legMs })
    setPlaying(0)
  }

  const select = (code: string) => {
    if (code === selected) return setSelected(null)
    setSelected(code)
    setFacing({ code })
  }

  const show = (next: View) => {
    setView(next)
    setPlaying(null)
    setKeyOpen(false)
  }

  /** Closes the panel and puts focus back on its place on the map. */
  const closePanel = () => {
    const code = selected
    setSelected(null)
    if (code) {
      mapBox.current
        ?.querySelector<SVGElement>(`[role="button"][data-code="${code}"]`)
        ?.focus({ preventScroll: true })
    }
  }

  const closeKey = () => {
    setKeyOpen(false)
    keyButton.current?.focus()
  }

  // Escape closes the key first, then the panel.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    if (keyOpen) closeKey()
    else if (selected) closePanel()
    else return
    e.preventDefault()
  }

  const continentsVisited = covered?.continents.filter((c) => c.done > 0).length ?? 0
  const continentsTotal = covered?.continents.length ?? 0

  return (
    <main id="main" tabIndex={-1} className="page-map" onKeyDown={onKeyDown}>
      <h1 className="visually-hidden">Map</h1>
      <div ref={mapBox} className="map-stage">
        <WorldMap
          scores={scores}
          current={current}
          selected={selected}
          onSelect={select}
          route={view === 'route' ? route : undefined}
          legsShown={playing ?? undefined}
          facing={facing}
        />
      </div>

      <div className="map-float map-float-start">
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
            <button type="button" disabled={legCount === 0} onClick={play}>
              ▶ Play route
            </button>
          ) : (
            <button type="button" onClick={() => setPlaying(null)}>
              ■ Stop
            </button>
          ))}
      </div>

      <div className="map-float map-float-end">
        <p role="status" className="map-chip">
          {covered ? (
            <>
              <span aria-hidden>
                {covered.done} / {covered.total} · {continentsVisited}
                {'\u00a0/\u00a0'}
                {continentsTotal} continents
              </span>
              <span className="visually-hidden">
                {covered.done} of {covered.total} places visited, on {continentsVisited} of{' '}
                {continentsTotal} continents
              </span>
            </>
          ) : (
            'Loading the rounds…'
          )}
        </p>
        {view === 'ratings' && (
          <div className="map-key">
            <button
              ref={keyButton}
              type="button"
              className="map-chip"
              aria-expanded={keyOpen}
              aria-controls="map-key"
              onClick={() => setKeyOpen((open) => !open)}
            >
              Key
            </button>
            {keyOpen && (
              <div id="map-key" className="map-key-popover">
                <Legend />
              </div>
            )}
          </div>
        )}
      </div>

      {view === 'route' && route && <RouteList route={route} />}
      {!selected && (
        <p className="map-hint">
          {view === 'route' && route?.places.length === 0
            ? 'The route starts at the first spin.'
            : 'Tap a country to see its songs.'}
        </p>
      )}

      {selected && data && (
        <CountryPanel code={selected} rounds={data.rounds} onClose={closePanel} />
      )}
    </main>
  )
}

/** The route in words, for screen readers. */
function RouteList({ route }: { route: Route }) {
  if (route.places.length === 0) return null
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
