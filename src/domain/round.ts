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

/** Every submitted card has been flipped, so the next spin can happen. */
export function isRoundDone(round: RoundProgress): boolean {
  return Object.keys(round.submissionStatus).every((uid) => uid in round.flipped)
}
