/** The parts of `group.config` that the domain rules depend on. */
export interface GroupConfig {
  rerollsPerSeason: number
  rerollWindowMins: number
  minDeadlineDays: number
}

export const DEFAULT_CONFIG: GroupConfig = {
  rerollsPerSeason: 5,
  rerollWindowMins: 60,
  minDeadlineDays: 3,
}

/** `groups/{g}/seasons/{year}/memberSeason/{uid}` */
export interface MemberSeason {
  rerollsUsed: number
  /** ISO codes this member re-rolled away this season. */
  rejected: string[]
}
