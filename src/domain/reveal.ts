/** One face-down (or flipped) card in the reveal: a member who has submitted this round. */
export interface RevealCard {
  uid: string
  late: boolean
  flipped: boolean
}

/**
 * Whether the round's cards can be flipped yet: only once the deadline has passed, even if every
 * song is in early. (An admin can still flip them all at once.) Mirrors recordsFlip() in
 * firestore.rules.
 */
export function flipsOpen(deadline: Date, now: Date): boolean {
  return now.getTime() > deadline.getTime()
}

/**
 * The round's cards, in turn order: one per member who has submitted. Members without a song
 * get no card. Anyone who has left the group but still submitted comes last.
 */
export function revealCards(
  memberIds: string[],
  statusByUid: Record<string, { late: boolean }>,
  flipped: Record<string, unknown>,
): RevealCard[] {
  const uids = [...memberIds, ...Object.keys(statusByUid).filter((u) => !memberIds.includes(u))]
  return uids
    .filter((uid) => uid in statusByUid)
    .map((uid) => ({ uid, late: statusByUid[uid].late, flipped: uid in flipped }))
}
