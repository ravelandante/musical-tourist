/** Wall-clock date and time in a time zone. `month` is 1–12. */
export interface ZonedParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  /** 0 = Sunday … 6 = Saturday */
  weekday: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    formatters.set(tz, f)
  }
  return f
}

function rawParts(date: Date, tz: string): Record<string, number> {
  const parts: Record<string, number> = {}
  for (const p of formatter(tz).formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value)
  }
  return parts
}

/** The wall-clock time at `date` in `tz`. */
export function zonedParts(date: Date, tz: string): ZonedParts {
  const { year, month, day, hour, minute } = rawParts(date, tz)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return { year, month, day, hour, minute, weekday }
}

/** Milliseconds `tz` is ahead of UTC at `date`. */
function offsetMs(date: Date, tz: string): number {
  const p = rawParts(date, tz)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - Math.floor(date.getTime() / 1000) * 1000
}

/**
 * The instant at which the wall clock in `tz` reads the given time. Day overflow is allowed
 * (`day: 32` rolls into the next month), as with `Date.UTC`.
 */
export function zonedTime(
  tz: string,
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
): Date {
  const wall = Date.UTC(year, month - 1, day, hour, minute)
  const first = wall - offsetMs(new Date(wall), tz)
  // Re-check in case the offset differs at the actual instant (a DST change in between).
  const second = wall - offsetMs(new Date(first), tz)
  return new Date(second)
}
