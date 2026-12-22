/**
 * The member who spins after `currentSpinner`, wrapping round the turn order. Falls back to the
 * first member if `currentSpinner` is null (first ever spin) or no longer in the group.
 */
export function nextSpinner(memberIds: readonly string[], currentSpinner: string | null): string {
  if (memberIds.length === 0) throw new Error('A group needs at least one member')
  const index = currentSpinner === null ? -1 : memberIds.indexOf(currentSpinner)
  return memberIds[(index + 1) % memberIds.length]
}
