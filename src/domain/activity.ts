/**
 * The round's activity log: one entry per action. Everyone in the group can read it, so a
 * payload never carries a song or a score.
 */
export interface ActivityPayloads {
  spin: { country: string }
  reroll: { from: string; to: string }
  submit: { late: boolean }
  /** An edit after the deadline that changed the song, so it now counts as late. */
  'late-edit': Record<string, never>
  /** The member replaced their song's link after its card was flipped. */
  'link-fix': Record<string, never>
  flip: { ownerId: string }
  /** The member's first save of their ratings (later edits aren't logged). */
  rate: Record<string, never>
  /** A member changed the turn order. */
  'turn-order': Record<string, never>
  /** An admin changed the rating categories, for rounds from the next spin on. */
  categories: Record<string, never>
  /** An admin chose who spins next, in place of `from`. */
  'next-spinner': { from: string; to: string }
  /** An admin moved the deadline. Times in epoch milliseconds. */
  deadline: { from: number; to: number }
  /** An admin flipped every face-down card at once: these members'. */
  'flip-all': { ownerIds: string[] }
  /** An admin revealed the ratings before everyone had rated. */
  'reveal-ratings': Record<string, never>
  /**
   * An admin voided the spin of round `round`, which had landed on `country`. Logged in the round
   * before, which is current again.
   */
  void: { round: number; country: string }
}

export type ActivityType = keyof ActivityPayloads

export type Activity = {
  [T in ActivityType]: { type: T; actorId: string; at: Date; payload: ActivityPayloads[T] }
}[ActivityType]

/**
 * One line of the log, without the time, e.g. "Alex re-rolled 🇵🇪 Peru → 🇲🇳 Mongolia".
 * `name`, `country` and `time` turn a member id, an ISO code and epoch milliseconds into labels.
 */
export function describeActivity(
  entry: Activity,
  name: (uid: string) => string,
  country: (code: string) => string,
  time: (ms: number) => string = (ms) => new Date(ms).toISOString(),
): string {
  const who = name(entry.actorId)
  switch (entry.type) {
    case 'spin':
      return `${who} spun ${country(entry.payload.country)}`
    case 'reroll':
      return `${who} re-rolled ${country(entry.payload.from)} → ${country(entry.payload.to)}`
    case 'submit':
      return entry.payload.late ? `${who} submitted late` : `${who} submitted`
    case 'late-edit':
      return `${who} changed their song after the deadline`
    case 'link-fix':
      return `${who} fixed their song’s link`
    case 'flip':
      return entry.payload.ownerId === entry.actorId
        ? `${who} flipped their own card`
        : `${who} flipped ${name(entry.payload.ownerId)}’s card`
    case 'rate':
      return `${who} rated`
    case 'turn-order':
      return `${who} changed the turn order`
    case 'categories':
      return `${who} changed the rating categories, from the next spin on`
    case 'next-spinner':
      return `${who} made ${name(entry.payload.to)} the next spinner, instead of ${name(entry.payload.from)}`
    case 'deadline':
      return `${who} moved the deadline from ${time(entry.payload.from)} to ${time(entry.payload.to)}`
    case 'flip-all':
      return `${who} flipped the remaining cards: ${entry.payload.ownerIds.map(name).join(', ')}`
    case 'reveal-ratings':
      return `${who} revealed the ratings early`
    case 'void':
      return `${who} voided round ${entry.payload.round}’s spin of ${country(entry.payload.country)}`
  }
}
