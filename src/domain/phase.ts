import { ratingTargets, type RatingRound } from '@/domain/rating'
import { flipsOpen } from '@/domain/reveal'
import { spinUnlocked } from '@/domain/round'

/** What the This Round page asks of one member right now: the one thing in its action card. */
export type HomePhase =
  /** It's your turn and the spin is unlocked. `unrated`: you have songs you haven't rated yet. */
  | { kind: 'spin'; unrated: boolean }
  /** The spin is unlocked (or there's no round yet) and someone else spins next. */
  | { kind: 'wait-spin'; spinner: string }
  /** Your song isn't in. `late`: the deadline has passed, so it will count as late. */
  | { kind: 'submit'; late: boolean }
  /** Your song is in and the deadline hasn't passed; these members, if any, are still to submit. */
  | { kind: 'checked-in'; pending: string[] }
  /** The deadline has passed, and this many cards are still face down. */
  | { kind: 'present'; faceDown: number }
  /** Every card is flipped and you have this many songs to rate. */
  | { kind: 'rate'; count: number }

export interface PhaseInput {
  /** The current round, or null before the first spin. */
  round: (RatingRound & { submissionStatus: Record<string, unknown>; deadline: Date }) | null
  me: string
  nextSpinnerId: string
  memberIds: string[]
  now: Date
}

/**
 * The action card's phase for `me`. The first rule that matches wins:
 * 1. No round, or the spin is unlocked and it's your turn → spin (even if you haven't rated:
 *    ratings stay editable after the spin).
 * 2. Spin locked: not in yet → submit; in, before the deadline → checked in
 *    (even if everyone is); otherwise → present (flip the cards).
 * 3. Spin unlocked, not your turn: not in yet → submit late; songs to rate → rate; otherwise →
 *    wait for the next spinner.
 */
export function homePhase({ round, me, nextSpinnerId, memberIds, now }: PhaseInput): HomePhase {
  const myTurn = nextSpinnerId === me
  if (round === null) {
    return myTurn ? { kind: 'spin', unrated: false } : { kind: 'wait-spin', spinner: nextSpinnerId }
  }

  const submitted = me in round.submissionStatus
  const pastDeadline = flipsOpen(round.deadline, now)
  const targets = ratingTargets(memberIds, round.submissionStatus, me)
  const unrated = targets.length > 0 && !(me in round.ratedBy)

  if (!spinUnlocked(round, now)) {
    if (!submitted) return { kind: 'submit', late: pastDeadline }
    if (!pastDeadline) {
      const pending = memberIds.filter((uid) => !(uid in round.submissionStatus))
      return { kind: 'checked-in', pending }
    }
    const faceDown = Object.keys(round.submissionStatus).filter((uid) => !(uid in round.flipped))
    return { kind: 'present', faceDown: faceDown.length }
  }

  if (myTurn) return { kind: 'spin', unrated }
  if (!submitted) return { kind: 'submit', late: pastDeadline }
  if (unrated) return { kind: 'rate', count: targets.length }
  return { kind: 'wait-spin', spinner: nextSpinnerId }
}
