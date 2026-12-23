import { geoEqualEarth } from 'd3-geo'
import type { GeoJsonObject } from 'geojson'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import {
  ComposableMap,
  Geographies,
  Geography,
  Line,
  Marker,
  Sphere,
  ZoomableGroup,
  useZoomPanContext,
} from 'react-simple-maps'
import type { Topology } from 'topojson-specification'
import { countries, countriesByCode, type Country } from '@/data/countries'
import { scoreStep, type CountryScore, type Route, type RoutePlace } from '@/domain'

/** Served from public/; built by `npm run build:countries`. */
export const MAP_URL = '/world-50m.topo.json'

/**
 * The drawing is always this wide; its height follows the shape of the space it's given, so the
 * map fills a tall phone screen as well as a wide laptop one. Until that's measured, the world's
 * own shape (Equal Earth is about 2.05 times as wide as it is tall).
 */
const WIDTH = 800
const WORLD_HEIGHT = 390
const MIN_ZOOM = 1
const MAX_ZOOM = 8
/** How far in the map starts when the world, fitted whole, would leave sea above and below. */
const MAX_START_ZOOM = 2
/** Africa and Europe in the middle, where the start zoom crops the world. */
const START_CENTER: [number, number] = [12, 12]

const tinyPlaces = countries.filter((c) => c.tiny)
const NO_SCORES: ReadonlyMap<string, CountryScore> = new Map()

interface Props {
  /** The map file: a URL, or the parsed TopoJSON (tests pass it directly). */
  geography?: string | Topology
  /** Played places, by code. Places missing from it are unvisited. */
  scores?: ReadonlyMap<string, CountryScore>
  /** The current round's country, outlined. */
  current?: string | null
  selected: string | null
  onSelect: (code: string) => void
  /** Set for the route view: its dots and arcs are drawn over neutral land. */
  route?: Route
  /** How many of the route's legs to draw, while it plays. All of them if unset. */
  legsShown?: number
}

/** The world, one shape per place, with dots for places too small to tap. Pans and zooms. */
export function WorldMap(props: Props) {
  const { geography = MAP_URL, scores = NO_SCORES, current = null, selected, onSelect } = props
  const { route, legsShown } = props
  const box = useRef<HTMLDivElement>(null)
  const height = useDrawingHeight(box)
  const projection = useMemo(
    () => geoEqualEarth().fitSize([WIDTH, height], { type: 'Sphere' }),
    [height],
  )
  const start = startView(height)
  // Where the reader has moved the map; until they do, it follows the start for the space.
  const [moved, setView] = useState<typeof start | null>(null)
  const view = moved ?? start
  const zoomBy = (factor: number) =>
    setView({
      ...view,
      zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * factor)),
    })
  const look = (country: Country) => lookOf(country, scores.get(country.code), current, selected)
  // Drawn again on top, so neighbouring shapes can't cover their outline.
  const raised = [current, selected].filter((code) => code && !countriesByCode.get(code)?.tiny)

  return (
    <div ref={box} className="world-map" data-view={route ? 'route' : 'ratings'}>
      <ComposableMap
        projection={projection}
        width={WIDTH}
        height={height}
        role="group"
        aria-label="World map"
      >
        <defs>
          <pattern
            id="map-unrated"
            width="4"
            height="4"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="4" height="4" className="map-unrated-bg" />
            <line x1="0" y1="0" x2="0" y2="4" className="map-unrated-line" />
          </pattern>
        </defs>
        <Sphere className="map-sea" />
        <ZoomableGroup
          center={view.center}
          zoom={view.zoom}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          translateExtent={[
            [0, 0],
            [WIDTH, height],
          ]}
          onMoveEnd={({ coordinates, zoom }) => {
            if (coordinates && zoom) setView({ center: coordinates, zoom })
          }}
        >
          {/* The library reads TopoJSON, though its type only names GeoJSON. */}
          <Geographies geography={geography as string | GeoJsonObject}>
            {({ geographies }) => (
              <>
                {geographies.map((geo) => {
                  const country = countriesByCode.get(String(geo.id))
                  if (!country) return null
                  const { attrs, label } = look(country)
                  return (
                    <Geography
                      key={geo.rsmKey}
                      geography={geo}
                      className="map-country"
                      {...attrs}
                      // Tiny places are tapped through their dot instead.
                      {...(country.tiny
                        ? { 'aria-hidden': true }
                        : pressable(country, label, selected, onSelect))}
                    />
                  )
                })}
                {geographies
                  .filter((geo) => raised.includes(String(geo.id)))
                  .map((geo) => (
                    <Geography
                      key={`raised-${geo.rsmKey}`}
                      geography={geo}
                      className="map-raised"
                      data-current={geo.id === current}
                      data-selected={geo.id === selected}
                      aria-hidden
                    />
                  ))}
              </>
            )}
          </Geographies>
          {tinyPlaces.map((c) => {
            const { attrs, label } = look(c)
            return (
              <TinyDot
                key={c.code}
                country={c}
                attrs={attrs}
                press={pressable(c, label, selected, onSelect)}
              />
            )
          })}
          {route && <RouteLayer route={route} legsShown={legsShown} onSelect={onSelect} />}
        </ZoomableGroup>
      </ComposableMap>
      <div className="map-controls">
        <button type="button" onClick={() => zoomBy(2)} aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={() => zoomBy(0.5)} aria-label="Zoom out">
          −
        </button>
        <button type="button" onClick={() => setView(null)}>
          Reset
        </button>
      </div>
    </div>
  )
}

/**
 * The drawing's height for the space the map is given, at WIDTH wide. Tracks the space as it
 * changes; stays at the world's own shape where it can't be measured (tests).
 */
function useDrawingHeight(box: RefObject<HTMLDivElement | null>): number {
  const [height, setHeight] = useState(WORLD_HEIGHT)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height: h } = entry.contentRect
      if (width === 0 || h === 0) return
      // Never shorter than the world, so a wide window letterboxes rather than crops.
      const next = Math.round(Math.min(WIDTH * 3, Math.max(WORLD_HEIGHT, (WIDTH * h) / width)))
      setHeight((prev) => (Math.abs(prev - next) < 2 ? prev : next))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [box])
  return height
}

/**
 * Where the map starts: the whole world, or, in a space taller than it is wide (a phone held
 * upright), zoomed in enough to fill more of it.
 */
function startView(height: number) {
  const zoom =
    height <= WIDTH ? MIN_ZOOM : Math.min(MAX_START_ZOOM, Math.max(MIN_ZOOM, height / WORLD_HEIGHT))
  return { center: zoom > 1 ? START_CENTER : ([0, 0] as [number, number]), zoom }
}

/**
 * The route's arcs and numbered dots, up to `legsShown` legs. Places are reached by the first
 * dot or by a drawn leg. The dots are for pointers only: each place is already a button.
 */
function RouteLayer(props: { route: Route; legsShown?: number; onSelect: Props['onSelect'] }) {
  const { route, onSelect } = props
  // Widths scale with the zoom by hand: non-scaling strokes don't mix well with pathLength dashes.
  const { k } = useZoomPanContext()
  const legs = route.legs.slice(0, props.legsShown ?? route.legs.length)
  const reached = new Set([
    ...route.places.slice(0, 1).map((p) => p.code),
    ...legs.map((l) => l.to),
  ])
  const at = (code: string) => countriesByCode.get(code)?.label
  return (
    <g className="map-route">
      {legs.map((leg, i) => {
        const from = at(leg.from)
        const to = at(leg.to)
        return (
          from &&
          to && (
            <Line
              key={i}
              from={from}
              to={to}
              pathLength={1}
              strokeWidth={1.5 / k}
              className="map-leg"
              data-current={leg.current}
            />
          )
        )
      })}
      {route.places
        .filter((p) => reached.has(p.code))
        .map((place) => (
          <RouteDot key={place.code} place={place} onSelect={onSelect} />
        ))}
    </g>
  )
}

/** A route stop: a dot that stays the same size at any zoom, with its round numbers beside it. */
function RouteDot({ place, onSelect }: { place: RoutePlace; onSelect: Props['onSelect'] }) {
  const { k } = useZoomPanContext()
  const label = countriesByCode.get(place.code)?.label
  if (!label) return null
  return (
    <Marker
      coordinates={label}
      className="map-stop"
      data-code={place.code}
      data-visited={place.visited}
      aria-hidden
      onClick={() => onSelect(place.code)}
    >
      <circle className="map-dot-hit" r={10 / k} />
      <circle className="map-stop-mark" r={4 / k} />
      <text className="map-stop-number" x={6 / k} y={-5 / k} fontSize={11 / k}>
        {place.numbers.join(' · ')}
      </text>
    </Marker>
  )
}

type Attrs = Record<`data-${string}`, string | number | boolean>

/** How a place is drawn (as data attributes the stylesheet colours) and what it's called. */
function lookOf(
  country: Country,
  played: CountryScore | undefined,
  current: string | null,
  selected: string | null,
): { attrs: Attrs; label: string } {
  const isCurrent = country.code === current
  const attrs: Attrs = {
    'data-code': country.code,
    'data-status': !played ? 'unplayed' : played.score === null ? 'unrated' : 'rated',
    'data-current': isCurrent,
    'data-selected': country.code === selected,
  }
  if (played?.score != null) attrs['data-step'] = scoreStep(played.score)

  const parts = [country.name]
  if (played) {
    parts.push(
      played.score === null ? 'not rated yet' : `${played.score.toFixed(1)} stars on average`,
    )
  }
  if (isCurrent) parts.push('this round')
  return { attrs, label: parts.join(', ') }
}

/** A dot that stays the same size on screen at any zoom, with a larger invisible tap area. */
function TinyDot(props: { country: Country; attrs: Attrs; press: ReturnType<typeof pressable> }) {
  const { k } = useZoomPanContext()
  return (
    <Marker coordinates={props.country.label} className="map-dot" {...props.attrs} {...props.press}>
      <circle className="map-dot-hit" r={10 / k} />
      <circle className="map-dot-mark" r={3 / k} />
    </Marker>
  )
}

/** Makes a shape behave like a toggle button, named after its place. */
function pressable(
  country: Country,
  label: string,
  selected: string | null,
  onSelect: Props['onSelect'],
) {
  return {
    role: 'button',
    tabIndex: 0,
    'aria-label': label,
    'aria-pressed': country.code === selected,
    onClick: () => onSelect(country.code),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onSelect(country.code)
      }
    },
  }
}
