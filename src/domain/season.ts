import { zonedParts } from '@/domain/time'

/** The season (calendar year in the group's time zone) a round spun at `spunAt` belongs to. */
export function seasonOf(spunAt: Date, tz: string): number {
  return zonedParts(spunAt, tz).year
}
