import {
  geoDistance,
  geoGraticule10,
  geoOrthographic,
  geoPath,
  type GeoPermissibleObjects,
} from 'd3-geo'
import type { Feature } from 'geojson'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import { countries, countriesByCode, type Country } from '@/data/countries'
import { scoreStep, type CountryScore, type Route, type RoutePlace } from '@/domain'
import { clampZoom, dragged, flick, glided, MIN_ZOOM, partWay, type Point } from './globe'
import { reducedMotion } from './motion'

/** Served from public/; built by `npm run build:countries`. */
export const MAP_URL = '/world-50m.topo.json'

/** The drawing's size in pixels, until the space it's given is measured. */
const UNMEASURED = { width: 800, height: 600 }
/** Space left around the globe when it's zoomed out. */
const MARGIN = 12
/** Africa and Europe face the reader, unless there's a current round to show. */
const START_CENTER: Point = [12, 12]
/** How far a pointer moves, in pixels, before it's a drag rather than a tap. */
const DRAG_THRESHOLD = 4
/** How much of a drag's end, in ms, sets the speed the globe glides on at. */
const FLICK_MS = 100
/** How long the globe takes to turn to a place, unless told. */
const TURN_MS = 600

const tinyPlaces = countries.filter((c) => c.tiny)
const NO_SCORES: ReadonlyMap<string, CountryScore> = new Map()
const GRATICULE = geoGraticule10()

/** A place for the globe to turn to. Each new object turns it, even to the same place again. */
export interface Facing {
  code: string
  /** How long the turn takes. */
  ms?: number
}

interface Props {
  /** The map file: a URL, or the parsed TopoJSON (tests pass it directly). */
  geography?: string | Topology
  /** Played places, by code. Places missing from it are unvisited. */
  scores?: ReadonlyMap<string, CountryScore>
  /** The current round's country, outlined. The globe opens on it. */
  current?: string | null
  selected: string | null
  onSelect: (code: string) => void
  /** Set for the route view: its dots and arcs are drawn over neutral land. */
  route?: Route
  /** How many of the route's legs to draw, while it plays. All of them if unset. */
  legsShown?: number
  facing?: Facing | null
}

/** Puts points and shapes on the drawing. Anything on the far side of the globe gives null. */
interface Globe {
  path: (shape: GeoPermissibleObjects) => string | null
  at: (point: Point) => Point | null
}

/**
 * The world as a globe, one shape per place, with dots for places too small to tap. Drags to
 * spin, and zooms. Places on the far side keep their (empty) button, for the keyboard.
 */
export function WorldMap(props: Props) {
  const { geography = MAP_URL, scores = NO_SCORES, current = null, selected, onSelect } = props
  const { route, legsShown, facing } = props
  const box = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const { width, height } = useSize(box)
  const { shapes, failed } = useShapes(geography)

  const start = (current && countriesByCode.get(current)?.label) || START_CENTER
  // Where the reader has turned the globe; until they do, it follows the start.
  const [turned, setTurned] = useState<Point | null>(null)
  const [zoom, setZoom] = useState(MIN_ZOOM)
  const [lon, lat] = turned ?? start
  const radius = Math.max(1, Math.min(width, height) / 2 - MARGIN) * zoom
  const { turnTo, glide, stopTurning } = useTurning([lon, lat], setTurned)
  useEffect(() => {
    const label = facing && countriesByCode.get(facing.code)?.label
    if (label) turnTo(label, facing.ms)
  }, [facing, turnTo])
  const zoomBy = (factor: number) => setZoom((z) => clampZoom(z * factor))

  const globe = useMemo<Globe>(() => {
    const projection = geoOrthographic()
      .scale(radius)
      .translate([width / 2, height / 2])
      .rotate([-lon, -lat])
      .clipExtent([
        [-MARGIN, -MARGIN],
        [width + MARGIN, height + MARGIN],
      ])
    const path = geoPath(projection).digits(1)
    return {
      path: (shape) => path(shape),
      at: (point) =>
        geoDistance(point, [lon, lat]) < Math.PI / 2 ? (projection(point) as Point | null) : null,
    }
  }, [radius, width, height, lon, lat])

  const dragging = useDragAndPinch({
    onGrab: stopTurning,
    onFlick: (velocity) =>
      glide(velocity, (by) => setTurned((prev) => dragged(prev ?? start, by, radius))),
    onDrag: (by) => {
      stopTurning()
      setTurned((prev) => dragged(prev ?? start, by, radius))
    },
    onZoom: zoomBy,
  })
  useWheelZoom(svg, zoomBy)

  const look = (country: Country) => lookOf(country, scores.get(country.code), current, selected)
  // Drawn again on top, so neighbouring shapes can't cover their outline.
  const raised = [current, selected].filter((code) => code && !countriesByCode.get(code)?.tiny)

  return (
    <div ref={box} className="world-map" data-view={route ? 'route' : 'ratings'}>
      <svg
        ref={svg}
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-label="World map"
        {...dragging}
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
        <circle className="map-sea" cx={width / 2} cy={height / 2} r={radius} />
        <path className="map-graticule" d={globe.path(GRATICULE) ?? undefined} />
        {shapes.map((shape) => {
          const country = countriesByCode.get(String(shape.id))
          if (!country) return null
          const { attrs, label } = look(country)
          return (
            <path
              key={country.code}
              d={globe.path(shape) ?? undefined}
              className="map-country"
              {...attrs}
              // Tiny places are tapped through their dot instead.
              {...(country.tiny
                ? { 'aria-hidden': true }
                : pressable(country, label, selected, onSelect, turnTo))}
            />
          )
        })}
        {shapes
          .filter((shape) => raised.includes(String(shape.id)))
          .map((shape) => (
            <path
              key={`raised-${shape.id}`}
              d={globe.path(shape) ?? undefined}
              className="map-raised"
              data-current={shape.id === current}
              data-selected={shape.id === selected}
              aria-hidden
            />
          ))}
        {tinyPlaces.map((c) => {
          const { attrs, label } = look(c)
          return (
            <TinyDot
              key={c.code}
              at={globe.at(c.label)}
              attrs={attrs}
              press={pressable(c, label, selected, onSelect, turnTo)}
            />
          )
        })}
        {route && (
          <RouteLayer globe={globe} route={route} legsShown={legsShown} onSelect={onSelect} />
        )}
      </svg>
      {failed && (
        <p role="alert" className="map-failed">
          The map couldn’t be loaded. Reload the page to try again.
        </p>
      )}
      <div className="map-controls">
        <button type="button" onClick={() => zoomBy(2)} aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={() => zoomBy(0.5)} aria-label="Zoom out">
          −
        </button>
        <button
          type="button"
          onClick={() => {
            turnTo(START_CENTER)
            setZoom(MIN_ZOOM)
          }}
        >
          Reset
        </button>
      </div>
    </div>
  )
}

/**
 * Moves the globe by itself, one way at a time: turning to face a point from wherever it is now
 * (a jump, under reduced motion), or gliding on after a flick (not at all, under reduced motion).
 */
function useTurning(center: Point, setCenter: (center: Point) => void) {
  const latest = useRef(center)
  const frame = useRef(0)
  useEffect(() => {
    latest.current = center
  })
  const gliding = useRef(false)
  /** Holds the globe still. Says whether that cut a glide short. */
  const stopTurning = useCallback(() => {
    cancelAnimationFrame(frame.current)
    const cut = gliding.current
    gliding.current = false
    return cut
  }, [])
  const turnTo = useCallback(
    (to: Point, ms = TURN_MS) => {
      stopTurning()
      const from = latest.current
      const total = reducedMotion() ? 0 : ms
      let began: number | null = null
      const step = (now: number) => {
        began ??= now
        const part = total === 0 ? 1 : Math.min(1, (now - began) / total)
        setCenter(partWay(from, to, part))
        if (part < 1) frame.current = requestAnimationFrame(step)
      }
      frame.current = requestAnimationFrame(step)
    },
    [setCenter, stopTurning],
  )
  const glide = useCallback(
    (velocity: [number, number], move: (by: [number, number]) => void) => {
      stopTurning()
      const from = flick(velocity)
      if (!from || reducedMotion()) return
      gliding.current = true
      let began: number | null = null
      let gone: Point = [0, 0]
      const step = (now: number) => {
        began ??= now
        const { by, done } = glided(from, now - began)
        move([by[0] - gone[0], by[1] - gone[1]])
        gone = by
        if (done) gliding.current = false
        else frame.current = requestAnimationFrame(step)
      }
      frame.current = requestAnimationFrame(step)
    },
    [stopTurning],
  )
  useEffect(() => () => void stopTurning(), [stopTurning])
  return { turnTo, glide, stopTurning }
}

/** The size of the space the map is given, in pixels, tracked as it changes. */
function useSize(box: RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState(UNMEASURED)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setSize({ width, height })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [box])
  return size
}

/** The places' shapes, fetched if the map is given as a URL. */
function useShapes(geography: string | Topology): { shapes: Feature[]; failed: boolean } {
  const [fetched, setFetched] = useState<Topology | 'failed' | null>(null)
  useEffect(() => {
    if (typeof geography !== 'string') return
    let stale = false
    fetch(geography)
      .then((res) => {
        if (!res.ok) throw new Error(`Map file: ${res.status}`)
        return res.json() as Promise<Topology>
      })
      .then(
        (topology) => !stale && setFetched(topology),
        () => !stale && setFetched('failed'),
      )
    return () => {
      stale = true
    }
  }, [geography])

  const topology = typeof geography === 'string' ? fetched : geography
  const shapes = useMemo(
    () =>
      topology && topology !== 'failed'
        ? feature(topology, topology.objects.countries as GeometryCollection).features
        : [],
    [topology],
  )
  return { shapes, failed: topology === 'failed' }
}

/**
 * Pointer handlers for the globe: one pointer drags, two pinch (and drag, by their middle). The
 * click that ends a drag is swallowed, so it doesn't select the place under it. So is a tap that
 * catches the globe while it glides.
 */
function useDragAndPinch(on: {
  /** The globe is touched. Returns whether that stopped a glide. */
  onGrab: () => boolean
  /** A one-pointer drag was let go, at this many pixels per ms. */
  onFlick: (velocity: [number, number]) => void
  onDrag: (by: [number, number]) => void
  onZoom: (factor: number) => void
}) {
  const pointers = useRef(new Map<number, Point>())
  const from = useRef<Point>([0, 0])
  const moved = useRef(false)

  // Where the drag has just been, and when. Starts over when a finger joins or leaves.
  const trail = useRef<{ at: Point; time: number }[]>([])

  const release = (e: PointerEvent) => {
    if (pointers.current.delete(e.pointerId)) trail.current = []
  }
  const letGo = (e: PointerEvent) => {
    const recent = trail.current.filter(({ time }) => e.timeStamp - time < FLICK_MS)
    const alone = pointers.current.size === 1 && pointers.current.has(e.pointerId)
    release(e)
    if (!alone || !moved.current || recent.length < 2) return
    const [first, last] = [recent[0], recent[recent.length - 1]]
    const ms = Math.max(16, e.timeStamp - first.time)
    on.onFlick([(last.at[0] - first.at[0]) / ms, (last.at[1] - first.at[1]) / ms])
  }
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return
      if (pointers.current.size === 0) {
        moved.current = on.onGrab()
        from.current = [e.clientX, e.clientY]
      }
      pointers.current.set(e.pointerId, [e.clientX, e.clientY])
      trail.current = []
    },
    onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
      const last = pointers.current.get(e.pointerId)
      if (!last) return
      const now: Point = [e.clientX, e.clientY]
      const others = [...pointers.current].filter(([id]) => id !== e.pointerId)
      if (!moved.current) {
        if (others.length === 0 && distance(from.current, now) < DRAG_THRESHOLD) return
        moved.current = true
      }
      // Keeps the drag going outside the map. Only now: capturing would retarget a tap's click.
      if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.setPointerCapture?.(e.pointerId)
      }
      pointers.current.set(e.pointerId, now)
      trail.current = [
        ...trail.current.filter(({ time }) => e.timeStamp - time < FLICK_MS),
        { at: now, time: e.timeStamp },
      ]
      const share = 1 / (others.length + 1)
      on.onDrag([(now[0] - last[0]) * share, (now[1] - last[1]) * share])
      if (others.length === 1) {
        const [, other] = others[0]
        on.onZoom(distance(other, now) / Math.max(1, distance(other, last)))
      }
    },
    onPointerUp: letGo,
    onPointerCancel: release,
    onPointerLeave: release,
    onClickCapture: (e: MouseEvent) => {
      // A click from the keyboard or a screen reader (detail 0) is never the end of a drag.
      if (moved.current && e.detail !== 0) e.stopPropagation()
      moved.current = false
    },
  }
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}

/** Zooms with the wheel or a trackpad pinch, instead of scrolling or zooming the page. */
function useWheelZoom(svg: RefObject<SVGSVGElement | null>, zoomBy: (factor: number) => void) {
  const latest = useRef(zoomBy)
  useEffect(() => {
    latest.current = zoomBy
  })
  useEffect(() => {
    const el = svg.current
    if (!el) return
    // React's own wheel handlers are passive, so can't prevent the scroll.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      // Lines rather than pixels in some browsers; trackpad pinches come as small ctrl+wheel steps.
      const pixels = e.deltaY * (e.deltaMode === 1 ? 20 : 1) * (e.ctrlKey ? 5 : 1)
      latest.current(2 ** (-pixels / 400))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [svg])
}

/**
 * The route's arcs and numbered dots, up to `legsShown` legs. Places are reached by the first
 * dot or by a drawn leg. The dots are for pointers only: each place is already a button.
 */
function RouteLayer(props: {
  globe: Globe
  route: Route
  legsShown?: number
  onSelect: Props['onSelect']
}) {
  const { globe, route, onSelect } = props
  const legs = route.legs.slice(0, props.legsShown ?? route.legs.length)
  const reached = new Set([
    ...route.places.slice(0, 1).map((p) => p.code),
    ...legs.map((l) => l.to),
  ])
  const label = (code: string) => countriesByCode.get(code)?.label
  return (
    <g className="map-route">
      {legs.map((leg, i) => {
        const from = label(leg.from)
        const to = label(leg.to)
        if (!from || !to) return null
        return (
          <path
            key={i}
            d={globe.path({ type: 'LineString', coordinates: [from, to] }) ?? undefined}
            // The finished legs' draw-in counts on this; the current one is dashed in pixels.
            pathLength={leg.current ? undefined : 1}
            className="map-leg"
            data-current={leg.current}
          />
        )
      })}
      {route.places
        .filter((p) => reached.has(p.code))
        .map((place) => {
          const point = label(place.code)
          const at = point && globe.at(point)
          return at && <RouteDot key={place.code} at={at} place={place} onSelect={onSelect} />
        })}
    </g>
  )
}

/** A route stop: a dot with its round numbers beside it. */
function RouteDot(props: { at: Point; place: RoutePlace; onSelect: Props['onSelect'] }) {
  const { at, place, onSelect } = props
  return (
    <g
      transform={`translate(${at[0]} ${at[1]})`}
      className="map-stop"
      data-code={place.code}
      data-visited={place.visited}
      aria-hidden
      onClick={() => onSelect(place.code)}
    >
      <circle className="map-dot-hit" r={14} />
      <circle className="map-stop-mark" r={5} />
      <text className="map-stop-number" x={8} y={-6} fontSize={13}>
        {place.numbers.join(' · ')}
      </text>
    </g>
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

/** A dot with a larger invisible tap area. Left empty on the far side of the globe. */
function TinyDot(props: { at: Point | null; attrs: Attrs; press: ReturnType<typeof pressable> }) {
  const { at, attrs, press } = props
  return (
    <g
      transform={at ? `translate(${at[0]} ${at[1]})` : undefined}
      className="map-dot"
      {...attrs}
      {...press}
    >
      {at && (
        <>
          <circle className="map-dot-hit" r={12} />
          <circle className="map-dot-mark" r={3.5} />
        </>
      )}
    </g>
  )
}

/** Makes a shape behave like a toggle button, named after its place. */
function pressable(
  country: Country,
  label: string,
  selected: string | null,
  onSelect: Props['onSelect'],
  turnTo: (point: Point) => void,
) {
  return {
    role: 'button',
    tabIndex: 0,
    'aria-label': label,
    'aria-pressed': country.code === selected,
    onClick: () => onSelect(country.code),
    // Moving through the places by keyboard brings each into view. Not on a tap: that may be a drag.
    onFocus: (e: FocusEvent) => {
      if (e.currentTarget.matches(':focus-visible')) turnTo(country.label)
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onSelect(country.code)
      }
    },
  }
}
