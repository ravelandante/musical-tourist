import { CONTINENTS, type Continent, type Country } from '@/data/country'
import { drawPool } from './pool'

/** How long the wheel spins, in milliseconds. */
export const SPIN_MS = 8000
/** Whole turns the wheel makes before it settles. */
export const SPIN_TURNS = 8

export interface WheelSlice {
  code: string
  continent: Continent
  /** Re-rolled away by the spinner this season: shown, but can't be landed on. */
  greyed: boolean
}

/**
 * The wheel for a spin: one slice per country still to play this cycle (played countries are
 * left off), grouped by continent and then by name. The spinner's re-rolled countries are greyed,
 * unless the pool had to fall back on them, in which case they're live.
 */
export function wheelSlices(
  all: readonly Country[],
  playedThisCycle: readonly string[],
  rejectedBySpinner: readonly string[],
): WheelSlice[] {
  const codes = all.map((c) => c.code)
  const { pool, refilled } = drawPool(codes, playedThisCycle, rejectedBySpinner)
  const live = new Set(pool)
  const played = new Set(playedThisCycle)
  const rejected = new Set(rejectedBySpinner)

  return all
    .filter((c) => live.has(c.code) || (rejected.has(c.code) && (refilled || !played.has(c.code))))
    .sort(
      (a, b) =>
        CONTINENTS.indexOf(a.continent) - CONTINENTS.indexOf(b.continent) ||
        a.name.localeCompare(b.name),
    )
    .map((c) => ({ code: c.code, continent: c.continent, greyed: !live.has(c.code) }))
}

const mod = (n: number, m: number) => ((n % m) + m) % m

/**
 * The slice under the pointer once the wheel has turned `rotation` degrees clockwise. Slice 0
 * starts at the pointer (12 o'clock) and slices run clockwise.
 */
export function sliceAtRotation(rotation: number, count: number): number {
  const width = 360 / count
  return Math.min(Math.floor(mod(-rotation, 360) / width), count - 1)
}

/**
 * Where the wheel should stop to land on slice `index`: `SPIN_TURNS` whole turns past `from`,
 * then on to a random point in the middle 70% of the slice (never on an edge).
 */
export function landingRotation(
  from: number,
  index: number,
  count: number,
  random: () => number = Math.random,
): number {
  const width = 360 / count
  const offset = (0.15 + 0.7 * random()) * width
  const target = mod(-(index * width + offset), 360)
  return from - mod(from, 360) + SPIN_TURNS * 360 + target
}

/** Ease-out cubic: fast at first, slowing to a stop. `t` runs from 0 to 1. */
export function easeOut(t: number): number {
  return 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3)
}
