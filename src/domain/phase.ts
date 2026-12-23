import { ratingTargets, type RatingRound } from '@/domain/rating'
import { flipsOpen } from '@/domain/reveal'
import { spinUnlocked } from '@/domain/round'

/** What the This Round page asks of one member right now: the one thing in its action card. */
export type HomePhase =
  /** You're done with this round (or there's none yet), and you're the one to spin next. */
  | { kind: 'spin' }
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

/** `me` can spin right now: it's their turn, and the current round (if any) is done. */
export function canSpin({ round, me, nextSpinnerId, now }: Omit<PhaseInput, 'memberIds'>): boolean {
  return nextSpinnerId === me && (round === null || spinUnlocked(round, now))
}

/** How many songs `me` has yet to rate: all of the others', until they save a rating. */
export function songsToRate(round: RatingRound, memberIds: string[], me: string): number {
  return me in round.ratedBy ? 0 : ratingTargets(memberIds, round.submissionStatus, me).length
}

/**
 * Who would miss out on rating if `me` spun now: `me`, then everyone else who sent a song.
 * Members who sat the round out aren't waited for, as with the ratings reveal.
 */
export function stillToRate(round: RatingRound, memberIds: string[], me: string): string[] {
  return [me, ...ratingTargets(memberIds, round.submissionStatus, me)].filter(
    (uid) => songsToRate(round, memberIds, uid) > 0,
  )
}

/**
 * The action card's phase for `me`. The first rule that matches wins:
 * 1. No round → spin if it's your turn, otherwise wait for the spinner.
 * 2. Spin locked: not in yet → submit; in, before the deadline → checked in
 *    (even if everyone is); otherwise → present (flip the cards).
 * 3. Spin unlocked: not in yet → submit late; songs to rate → rate; otherwise → spin if it's
 *    your turn, or wait for the next spinner.
 * The next spinner can spin throughout 3 (see canSpin): this only decides what comes first.
 */
export function homePhase({ round, me, nextSpinnerId, memberIds, now }: PhaseInput): HomePhase {
  const next: HomePhase =
    nextSpinnerId === me ? { kind: 'spin' } : { kind: 'wait-spin', spinner: nextSpinnerId }
  if (round === null) return next

  const submitted = me in round.submissionStatus
  const pastDeadline = flipsOpen(round.deadline, now)

  if (!spinUnlocked(round, now)) {
    if (!submitted) return { kind: 'submit', late: pastDeadline }
    if (!pastDeadline) {
      const pending = memberIds.filter((uid) => !(uid in round.submissionStatus))
      return { kind: 'checked-in', pending }
    }
    const faceDown = Object.keys(round.submissionStatus).filter((uid) => !(uid in round.flipped))
    return { kind: 'present', faceDown: faceDown.length }
  }

  if (!submitted) return { kind: 'submit', late: pastDeadline }
  const count = songsToRate(round, memberIds, me)
  return count > 0 ? { kind: 'rate', count } : next
}
