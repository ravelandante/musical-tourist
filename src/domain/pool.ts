export interface DrawPoolResult {
  /** ISO codes the spinner may land on. Never empty while `all` isn't. */
  pool: string[]
  /** Every country has been played: the spin starts a new cycle and clears `playedThisCycle`. */
  refilled: boolean
}

/**
 * The countries a spinner can land on: all − played this cycle − the spinner's rejected ones.
 *
 * - If only the spinner's rejected countries are left unplayed, the rejections are ignored
 *   rather than refilling early.
 * - Once everything has been played, the pool refills (minus the spinner's rejections, unless
 *   that would leave nothing).
 */
export function drawPool(
  all: readonly string[],
  playedThisCycle: readonly string[],
  rejectedBySpinner: readonly string[],
): DrawPoolResult {
  const played = new Set(playedThisCycle)
  const rejected = new Set(rejectedBySpinner)

  const unplayed = all.filter((c) => !played.has(c))
  if (unplayed.length > 0) {
    const allowed = unplayed.filter((c) => !rejected.has(c))
    return { pool: allowed.length > 0 ? allowed : unplayed, refilled: false }
  }

  const allowed = all.filter((c) => !rejected.has(c))
  return { pool: allowed.length > 0 ? allowed : [...all], refilled: true }
}

/** Picks one country from the pool. `random` returns a number in [0, 1), like `Math.random`. */
export function pickCountry(pool: readonly string[], random: () => number = Math.random): string {
  if (pool.length === 0) throw new Error('Cannot pick from an empty pool')
  const index = Math.min(Math.floor(random() * pool.length), pool.length - 1)
  return pool[index]
}
