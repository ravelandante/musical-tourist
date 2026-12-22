/** Admin corrections to the current round (the Admin page). */
import { ratingOpen, type RatingRound } from './rating'
import { previousRoundId, type RoundProgress } from './round'

/** How far ahead an admin may move a deadline. Keep in sync with changesDeadline() in firestore.rules. */
export const MAX_DEADLINE_DAYS = 28

const DAY_MS = 24 * 60 * 60 * 1000

export type DeadlineProblem = 'invalid' | 'before-spin' | 'too-far'

/**
 * Why an admin can't move the deadline to `deadline`, or null if they can. Any time from the
 * spin onwards will do, past times included: a deadline of now unlocks a round nobody played.
 */
export function deadlineProblem(deadline: Date, spunAt: Date, now: Date): DeadlineProblem | null {
  if (Number.isNaN(deadline.getTime())) return 'invalid'
  if (deadline.getTime() < spunAt.getTime()) return 'before-spin'
  if (deadline.getTime() > now.getTime() + MAX_DEADLINE_DAYS * DAY_MS) return 'too-far'
  return null
}

/**
 * The late flags that change when the deadline moves to `deadline`, by member. A song counts
 * from when it last went in (its first submission, or a song change after the deadline), and is
 * on time at or before the deadline, as the rules decide when it's submitted.
 */
export function restatus(
  statusByUid: Record<string, { at: Date; late: boolean }>,
  deadline: Date,
): Record<string, boolean> {
  const changes: Record<string, boolean> = {}
  for (const [uid, { at, late }] of Object.entries(statusByUid)) {
    const lateNow = at.getTime() > deadline.getTime()
    if (lateNow !== late) changes[uid] = lateNow
  }
  return changes
}

/**
 * The members whose cards are still face down, in turn order (anyone not in `memberIds`, say
 * someone who has left, comes last). Keep in sync with flipsAllCards() in firestore.rules.
 */
export function faceDownCards(round: RoundProgress, memberIds: string[]): string[] {
  const down = Object.keys(round.submissionStatus).filter((uid) => !(uid in round.flipped))
  const order = (uid: string) => {
    const i = memberIds.indexOf(uid)
    return i === -1 ? memberIds.length : i
  }
  return down.sort((a, b) => order(a) - order(b))
}

/**
 * An admin can reveal the ratings before everyone has rated: once rating is open (there are
 * songs, all face up), and if they aren't revealed already. Keep in sync with revealsRatings()
 * in firestore.rules.
 */
export function canRevealRatings(round: RatingRound): boolean {
  return ratingOpen(round) && !round.ratingsRevealed
}

/** The parts of the group's state a void rolls back. */
export interface VoidableState {
  currentRoundId: string | null
  nextSpinnerId: string
  cycle: number
  playedThisCycle: string[]
}

export type VoidProblem = 'no-round' | 'new-cycle'

/**
 * Why an admin can't void the current spin, or null if they can. The first spin of a new cycle
 * (after the pool refilled) can't be voided: rolling it back would mean rebuilding the whole
 * previous cycle's list. The very first spin of all can be. Keep in sync with voidsRound() in
 * firestore.rules.
 */
export function voidProblem(state: VoidableState): VoidProblem | null {
  if (state.currentRoundId === null) return 'no-round'
  if (state.cycle > 1 && state.playedThisCycle.length === 1) return 'new-cycle'
  return null
}

/**
 * The group's state with the current spin undone: the round before is current again, the voided
 * round's spinner spins next, and its country (its last, after any re-rolls) is back in the pool.
 */
export function voidedState(
  state: VoidableState & { currentRoundId: string },
  round: { spinnerId: string; country: string },
): VoidableState {
  return {
    currentRoundId: previousRoundId(state.currentRoundId),
    nextSpinnerId: round.spinnerId,
    cycle: state.cycle,
    playedThisCycle: state.playedThisCycle.filter((c) => c !== round.country),
  }
}
