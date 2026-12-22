/** The parts of a round that decide whether the group can move on. */
export interface RoundProgress {
  /** Who has submitted, keyed by uid. */
  submissionStatus: Record<string, unknown>
  /** Whose cards have been flipped, keyed by uid. */
  flipped: Record<string, unknown>
}

/** Round ids are the round numbers as strings: "1", "2", … */
export function nextRoundId(currentRoundId: string | null): string {
  return currentRoundId === null ? '1' : String(Number(currentRoundId) + 1)
}

/** The round before this one, or null if this is the first (or there is none). */
export function previousRoundId(currentRoundId: string | null): string | null {
  return currentRoundId === null || currentRoundId === '1'
    ? null
    : String(Number(currentRoundId) - 1)
}

/** Every submitted card has been flipped (trivially true if nobody has submitted). */
export function allCardsFlipped(round: RoundProgress): boolean {
  return Object.keys(round.submissionStatus).every((uid) => uid in round.flipped)
}

/**
 * The next spin can happen: every submitted card is flipped, and either a song is in or the
 * deadline has passed. A fresh round can't be skipped by accident, and a week where nobody
 * submits can't stall the group for ever. Keep in sync with currentRoundDone() in the rules.
 */
export function spinUnlocked(round: RoundProgress & { deadline: Date }, now: Date): boolean {
  const anySong = Object.keys(round.submissionStatus).length > 0
  return allCardsFlipped(round) && (anySong || now.getTime() > round.deadline.getTime())
}

export type SpinLock = 'face-down' | 'no-songs' | null

/** Why the next spin is still locked, or null if it isn't. */
export function spinLock(round: RoundProgress & { deadline: Date }, now: Date): SpinLock {
  if (!allCardsFlipped(round)) return 'face-down'
  return spinUnlocked(round, now) ? null : 'no-songs'
}
