/**
 * The member who spins after `currentSpinner`, wrapping round the turn order. Falls back to the
 * first member if `currentSpinner` is null (first ever spin) or no longer in the group.
 */
export function nextSpinner(memberIds: readonly string[], currentSpinner: string | null): string {
  if (memberIds.length === 0) throw new Error('A group needs at least one member')
  const index = currentSpinner === null ? -1 : memberIds.indexOf(currentSpinner)
  return memberIds[(index + 1) % memberIds.length]
}

/** A copy of `list` with the item at `index` moved `by` places (unchanged if that's off the end). */
export function moveItem<T>(list: readonly T[], index: number, by: number): T[] {
  const to = index + by
  const moved = [...list]
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return moved
  moved.splice(to, 0, ...moved.splice(index, 1))
  return moved
}

/** Whether two turn orders hold the same members, in any order. */
export function sameMembers(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && new Set(a).size === a.length && b.every((uid) => a.includes(uid))
}
