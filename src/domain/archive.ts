/**
 * The archive: every round but the current one, newest first. Round ids are their numbers,
 * so the order comes from those.
 */
export function archiveRounds<R extends { number: number }>(
  rounds: readonly (readonly [id: string, round: R])[],
  currentRoundId: string | null,
): [id: string, round: R][] {
  return rounds
    .filter(([id]) => id !== currentRoundId)
    .map(([id, round]): [string, R] => [id, round])
    .sort(([, a], [, b]) => b.number - a.number)
}

/**
 * Past rounds grouped by season, newest season first, keeping each season's rounds in the order
 * given (newest first, from archiveRounds).
 */
export function bySeason<R extends { season: number }>(
  rounds: readonly (readonly [id: string, round: R])[],
): { season: number; rounds: [id: string, round: R][] }[] {
  const seasons = new Map<number, [string, R][]>()
  for (const [id, round] of rounds) {
    const list = seasons.get(round.season) ?? []
    list.push([id, round])
    seasons.set(round.season, list)
  }
  return [...seasons].sort(([a], [b]) => b - a).map(([season, list]) => ({ season, rounds: list }))
}
