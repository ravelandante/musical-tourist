export const STAMP_INKS = 4
export const STAMP_SHAPES = ['rect', 'oval', 'circle'] as const
export type StampShape = (typeof STAMP_SHAPES)[number]

export interface StampLook {
  /** Which of the STAMP_INKS ink colours, 0-based. */
  ink: number
  shape: StampShape
  /** Degrees, within ±8. */
  tilt: number
}

/** A small, stable hash, so neighbouring rounds don't step through the looks in order. */
function mix(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

/** How a round's passport stamp looks: the same every time for the same round. */
export function stampLook(roundNumber: number): StampLook {
  const h = mix(roundNumber)
  return {
    ink: h % STAMP_INKS,
    shape: STAMP_SHAPES[(h >>> 4) % STAMP_SHAPES.length],
    tilt: ((h >>> 8) % 17) - 8,
  }
}
