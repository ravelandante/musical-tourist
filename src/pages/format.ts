const FORMAT: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
}

/** A time in the viewer's zone, plus the group's zone if that reads differently. */
export function formatTime(date: Date, groupTz: string): string {
  const local = date.toLocaleString(undefined, FORMAT)
  const group = date.toLocaleString(undefined, { ...FORMAT, timeZone: groupTz })
  return local === group ? local : `${local} (${group} group time)`
}
