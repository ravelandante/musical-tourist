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
