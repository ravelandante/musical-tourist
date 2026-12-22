import { useId } from 'react'
import { countriesByCode } from '@/data/countries'
import { stampLook, type StampShape } from '@/domain'
import { GLYPH, NAME_SIZE, nameLines } from './stampLines'

const W = 120
const H = 90
const CX = W / 2
const CY = H / 2
/** How wide the country name may run inside each shape. */
const NAME_WIDTH: Record<StampShape, number> = { rect: 98, oval: 86, circle: 64 }
/** The small lines (round, date) sit a little further in on a circle, clear of its ring. */
const SMALL: Record<StampShape, { top: number; bottom: number; size: number }> = {
  rect: { top: 29, bottom: 66, size: 8 },
  oval: { top: 29, bottom: 66, size: 8 },
  circle: { top: 32, bottom: 63, size: 6.5 },
}
function Frame({ shape }: { shape: StampShape }) {
  if (shape === 'rect') {
    return (
      <>
        <rect x="4" y="4" width={W - 8} height={H - 8} rx="7" strokeWidth="3" />
        <rect x="9.5" y="9.5" width={W - 19} height={H - 19} rx="4" strokeWidth="1" />
      </>
    )
  }
  if (shape === 'oval') {
    return (
      <>
        <ellipse cx={CX} cy={CY} rx={W / 2 - 4} ry={H / 2 - 4} strokeWidth="3" />
        <ellipse cx={CX} cy={CY} rx={W / 2 - 10} ry={H / 2 - 10} strokeWidth="1" />
      </>
    )
  }
  return (
    <>
      <circle cx={CX} cy={CY} r={H / 2 - 3} strokeWidth="3" />
      <circle cx={CX} cy={CY} r={H / 2 - 9} strokeWidth="1" />
    </>
  )
}

/**
 * A passport stamp for a finished round: its number, the country and the date, inked in one of
 * a few colours and shapes and set at a slight angle (all fixed by the round number). It only
 * decorates text that says the same thing, so screen readers skip it.
 */
export function Stamp({
  country,
  roundNumber,
  date,
}: {
  /** ISO code. */
  country: string
  roundNumber: number
  date: Date
}) {
  const filterId = useId()
  const { ink, shape, tilt } = stampLook(roundNumber)
  const name = countriesByCode.get(country)?.name ?? country
  const width = NAME_WIDTH[shape]
  const lines = nameLines(name, width)
  const size = lines.length === 1 ? NAME_SIZE : NAME_SIZE - 2.5
  const small = SMALL[shape]
  const two = lines.length > 1
  const when = date
    .toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    .toUpperCase()

  return (
    <svg
      className="stamp"
      data-ink={ink}
      data-shape={shape}
      viewBox={`0 0 ${W} ${H}`}
      style={{ rotate: `${tilt}deg` }}
      aria-hidden="true"
      focusable="false"
    >
      <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.9"
          numOctaves="2"
          seed={roundNumber}
          result="noise"
        />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.6" result="rough" />
        <feColorMatrix
          in="noise"
          type="matrix"
          values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3.5 3.2"
          result="speckle"
        />
        <feComposite in="rough" in2="speckle" operator="in" />
      </filter>
      <g filter={`url(#${filterId})`} fill="none" stroke="currentColor">
        <Frame shape={shape} />
        <g fill="currentColor" stroke="none" textAnchor="middle">
          <text
            x={CX}
            y={two ? small.top - 5 : small.top}
            fontSize={small.size + 0.5}
            letterSpacing="1.5"
          >
            ROUND {roundNumber}
          </text>
          {lines.map((line, i) => (
            <text
              key={line}
              className="stamp-name"
              x={CX}
              y={(two ? 41 : 50) + i * (size + 1)}
              fontSize={size}
              {...(line.length * size * GLYPH > width && {
                textLength: width,
                lengthAdjust: 'spacingAndGlyphs',
              })}
            >
              {line}
            </text>
          ))}
          <text
            x={CX}
            y={two ? small.bottom + 4 : small.bottom}
            fontSize={small.size}
            letterSpacing="1"
          >
            {when}
          </text>
        </g>
      </g>
    </svg>
  )
}
