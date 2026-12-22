import type { GroupConfig, MemberSeason } from '@/domain/types'

export interface RerollableRound {
  spinnerId: string
  spunAt: Date
  /** Who has submitted. Once anyone has, the country is settled. */
  submissionStatus: Record<string, unknown>
}

export type RerollCheck =
  | { ok: true }
  | { ok: false; reason: 'not-spinner' | 'window-closed' | 'has-submissions' | 'no-rerolls-left' }

/**
 * Whether `userId` may re-roll `round` at `now`. `memberSeason` is the spinner's record for the
 * round's season (undefined if they have none yet).
 */
export function canReroll(
  round: RerollableRound,
  userId: string,
  now: Date,
  memberSeason: MemberSeason | undefined,
  config: Pick<GroupConfig, 'rerollsPerSeason' | 'rerollWindowMins'>,
): RerollCheck {
  if (userId !== round.spinnerId) return { ok: false, reason: 'not-spinner' }

  const closesAt = round.spunAt.getTime() + config.rerollWindowMins * 60 * 1000
  if (now.getTime() > closesAt) return { ok: false, reason: 'window-closed' }

  if (Object.keys(round.submissionStatus).length > 0) {
    return { ok: false, reason: 'has-submissions' }
  }

  if ((memberSeason?.rerollsUsed ?? 0) >= config.rerollsPerSeason) {
    return { ok: false, reason: 'no-rerolls-left' }
  }

  return { ok: true }
}
