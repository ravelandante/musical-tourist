import { DEFAULT_CONFIG } from '@/domain/types'
import { zonedParts, zonedTime } from '@/domain/time'

export const DEADLINE_HOUR = 16

export interface DeadlineOptions {
  /** The first Sunday 16:00 strictly after the spin (can be later the same day). */
  thisSunday: Date
  /** One week after `thisSunday`. */
  sundayAfter: Date
  /** `thisSunday` if it is at least `minDays` away, otherwise `sundayAfter`. */
  default: Date
}

const DAY_MS = 24 * 60 * 60 * 1000

/** The two deadlines a spinner can choose between, in the group's time zone. */
export function deadlineOptions(
  spunAt: Date,
  tz: string,
  minDays: number = DEFAULT_CONFIG.minDeadlineDays,
): DeadlineOptions {
  const local = zonedParts(spunAt, tz)
  const daysToSunday = (7 - local.weekday) % 7
  const sunday = (offsetDays: number) =>
    zonedTime(tz, local.year, local.month, local.day + offsetDays, DEADLINE_HOUR)

  let thisSunday = sunday(daysToSunday)
  let sundayAfter = sunday(daysToSunday + 7)
  if (thisSunday.getTime() <= spunAt.getTime()) {
    thisSunday = sundayAfter
    sundayAfter = sunday(daysToSunday + 14)
  }

  const farEnough = thisSunday.getTime() - spunAt.getTime() >= minDays * DAY_MS
  return { thisSunday, sundayAfter, default: farEnough ? thisSunday : sundayAfter }
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/**
 * How long until the deadline, roughly: "2 days 4 h", "3 h 20 min", "5 min". Null once it has
 * passed. Rounds down, except that the last minute still reads "1 min".
 */
export function timeLeft(deadline: Date, now: Date): string | null {
  const ms = deadline.getTime() - now.getTime()
  if (ms <= 0) return null
  const days = Math.floor(ms / DAY)
  const hours = Math.floor((ms % DAY) / HOUR)
  const minutes = Math.floor((ms % HOUR) / MINUTE)
  if (days > 0) return `${days} ${days === 1 ? 'day' : 'days'}${hours ? ` ${hours} h` : ''}`
  if (hours > 0) return `${hours} h${minutes ? ` ${minutes} min` : ''}`
  return `${Math.max(minutes, 1)} min`
}
