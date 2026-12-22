import { memo, type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { countriesByCode, type Continent } from '@/data/countries'
import { easeOut, landingRotation, sliceAtRotation, SPIN_MS, type WheelSlice } from '@/domain'
import { countryLabel } from './format'
import { reducedMotion } from './motion'

/** A continent's colour, as the stylesheet's token (so it follows the theme). */
function continentColour(continent: Continent): string {
  return `var(--continent-${continent.toLowerCase().replace(' ', '-')})`
}
const R = 100
const TICK_FROM = 82

/** A point on the rim, `deg` clockwise from 12 o'clock. */
function rim(deg: number, radius = R): string {
  const rad = (deg * Math.PI) / 180
  return `${(radius * Math.sin(rad)).toFixed(3)} ${(-radius * Math.cos(rad)).toFixed(3)}`
}

/** The slices themselves: hundreds of paths, so drawn once and left alone while turning. */
const Slices = memo(function Slices({ slices }: { slices: WheelSlice[] }) {
  const width = 360 / slices.length
  if (slices.length === 1) {
    return (
      <circle
        className="wheel-slice"
        r={R}
        style={{ '--slice': continentColour(slices[0].continent) } as CSSProperties}
      />
    )
  }
  // Tick marks between slices, on the rim only (full-length lines blur into the centre).
  const ticks = slices.map((_, i) => `M${rim(i * width, TICK_FROM)}L${rim(i * width)}`).join('')
  return (
    <>
      {slices.map((s, i) => (
        <path
          key={s.code}
          d={`M0 0L${rim(i * width)}A${R} ${R} 0 0 1 ${rim((i + 1) * width)}Z`}
          className="wheel-slice"
          data-greyed={s.greyed}
          style={{ '--slice': continentColour(s.continent) } as CSSProperties}
        />
      ))}
      <path className="wheel-ticks" d={ticks} strokeWidth="0.35" opacity="0.8" />
    </>
  )
})

/**
 * The spin wheel. Without a `target` it sits still as a preview. Given one (already drawn and
 * saved), it spins for SPIN_MS and lands on it, then calls `onLanded`. With reduced motion it
 * lands straight away. The target is fixed for the wheel's lifetime: remount it (with a `key`)
 * to spin again.
 */
export function Wheel({
  slices,
  target,
  onLanded,
}: {
  slices: WheelSlice[]
  target?: string
  onLanded?: () => void
}) {
  const count = slices.length
  const [plan] = useState(() => {
    const index = slices.findIndex((s) => s.code === target)
    if (index < 0) return null
    return { index, end: landingRotation(0, index, count), instant: reducedMotion() }
  })
  const [phase, setPhase] = useState<'still' | 'spinning' | 'landed'>(
    plan === null ? 'still' : plan.instant ? 'landed' : 'spinning',
  )
  const [pointer, setPointer] = useState(plan?.instant ? plan.index : 0)
  const turning = useRef<SVGGElement>(null)
  const frame = useRef(0)
  const landedRef = useRef(onLanded)
  useLayoutEffect(() => {
    landedRef.current = onLanded
  })

  function turnTo(rotation: number) {
    turning.current?.setAttribute('transform', `rotate(${rotation})`)
  }

  function land() {
    if (!plan) return
    cancelAnimationFrame(frame.current)
    turnTo(plan.end)
    setPointer(plan.index)
    setPhase('landed')
    landedRef.current?.()
  }

  useEffect(() => {
    if (!plan) return
    if (plan.instant) {
      turnTo(plan.end)
      landedRef.current?.()
      return
    }
    let start: number | null = null
    let shown = -1
    const step = (now: number) => {
      start ??= now
      const t = (now - start) / SPIN_MS
      if (t >= 1) {
        land()
        return
      }
      const rotation = plan.end * easeOut(t)
      turnTo(rotation)
      const under = sliceAtRotation(rotation, count)
      if (under !== shown) {
        shown = under
        setPointer(under)
      }
      frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame.current)
    // Runs once: the plan is fixed for the wheel's lifetime, and `land` only reads refs and it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const under = slices[pointer]
  const country = under && countriesByCode.get(under.code)

  return (
    <div className="wheel">
      <p
        className="wheel-label"
        data-greyed={under?.greyed}
        aria-hidden={phase === 'spinning'}
        style={{
          borderColor:
            phase !== 'still' && country ? continentColour(country.continent) : undefined,
        }}
      >
        {phase === 'still' ? (
          `${count} ${count === 1 ? 'country' : 'countries'} on the wheel`
        ) : (
          <>
            <span className="wheel-flag">{country?.flag}</span> {country?.name ?? under?.code}
          </>
        )}
      </p>
      <svg viewBox="-105 -112 210 217" role="img" aria-label="Spin wheel">
        <g ref={turning}>
          <Slices slices={slices} />
        </g>
        <circle className="wheel-frame" r={R} strokeWidth="1.5" />
        <circle className="wheel-hub" r="22" strokeWidth="1.5" />
        <circle className="wheel-pin" r="4" />
        <path className="wheel-pin" d="M-7 -111L7 -111L0 -94Z" />
      </svg>
      {phase === 'spinning' && (
        <button type="button" className="link" onClick={land}>
          Skip
        </button>
      )}
      {phase === 'landed' && target && (
        <p role="status" className="wheel-result">
          {countryLabel(target)}!
        </p>
      )}
    </div>
  )
}
