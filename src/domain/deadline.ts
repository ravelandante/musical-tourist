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
