import { countriesByCode } from '@/data/countries'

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

/** A time in the viewer's zone only: "Sun 10 Jan, 16:00". */
export function formatLocalTime(date: Date): string {
  return date.toLocaleString(undefined, FORMAT)
}

/** A country's flag and name, or its code if it isn't in the dataset. */
export function countryLabel(code: string): string {
  const country = countriesByCode.get(code)
  return country ? `${country.flag} ${country.name}` : code
}

/** A short time in the viewer's zone, for log lines: "Sun 16:02". */
export function formatShortTime(date: Date): string {
  return date.toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })
}

/** "Bob", "Bob and Cat", "Bob, Cat and Dan". */
export function listNames(names: string[]): string {
  return new Intl.ListFormat('en', { type: 'conjunction' }).format(names)
}

/** The first letter of a name, for an avatar. */
export function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? '?'
}
