import { songScore, type Rating } from './rating'

/** What the map needs from a round. */
export interface MapRound {
  country: string
  submissionStatus: Record<string, unknown>
}

/** One place on the map, summed over every round it was played in. */
export interface CountryScore {
  /** Average of its songs' scores. Null while none of them has been rated (or can be seen). */
  score: number | null
  songs: number
  /** Round ids, in the order given. */
  rounds: string[]
}

/**
 * Each played place's score. A round with no songs doesn't count: the place stays unvisited.
 * `ratingsByRound` holds the ratings that can be seen; a round missing from it counts as unrated.
 */
export function countryScores(
  rounds: [string, MapRound][],
  ratingsByRound: ReadonlyMap<string, Rating[]>,
): Map<string, CountryScore> {
  const songScores = new Map<string, number[]>()
  const result = new Map<string, CountryScore>()

  for (const [id, round] of rounds) {
    const owners = Object.keys(round.submissionStatus)
    if (owners.length === 0) continue

    const entry = result.get(round.country) ?? { score: null, songs: 0, rounds: [] }
    entry.songs += owners.length
    entry.rounds.push(id)
    result.set(round.country, entry)

    const ratings = ratingsByRound.get(id) ?? []
    const scores = songScores.get(round.country) ?? []
    for (const owner of owners) {
      const s = songScore(ratings, owner)
      if (s !== null) scores.push(s)
    }
    songScores.set(round.country, scores)
  }

  for (const [code, entry] of result) {
    const scores = songScores.get(code)!
    if (scores.length > 0) entry.score = scores.reduce((a, b) => a + b, 0) / scores.length
  }
  return result
}

/** Colour steps on the map's rating scale. */
export const SCORE_STEPS = 5

/** Which step (1 to 5) of the map's colour scale a 1–5 score falls in, in equal bands. */
export function scoreStep(score: number): number {
  const band = (5 - 1) / SCORE_STEPS
  return Math.min(SCORE_STEPS, Math.max(1, Math.floor((score - 1) / band) + 1))
}

/** The score range a step covers, for the legend. */
export function stepRange(step: number): [number, number] {
  const band = (5 - 1) / SCORE_STEPS
  return [1 + (step - 1) * band, 1 + step * band]
}

/** What a place's panel on the map shows. */
export interface CountryRounds<R> {
  /** Finished rounds played there, newest first. */
  past: [string, R][]
  /** Whether it is the current round's country. */
  current: boolean
}

/**
 * The rounds played in one place, from rounds given oldest first. The current round is kept
 * apart: its songs and ratings can't all be seen yet.
 */
export function roundsIn<R extends { country: string }>(
  rounds: [string, R][],
  code: string,
  currentRoundId: string | null,
): CountryRounds<R> {
  const here = rounds.filter(([, round]) => round.country === code)
  return {
    past: here.filter(([id]) => id !== currentRoundId).reverse(),
    current: here.some(([id]) => id === currentRoundId),
  }
}

/** One dot on the route: a place, with the numbers of the rounds that stopped there. */
export interface RoutePlace {
  code: string
  /** Round numbers, in order. The current round's is last, if it's here. */
  numbers: number[]
  /** Whether a finished round stopped here (otherwise only the current one has). */
  visited: boolean
  /** Whether the current round is here. */
  current: boolean
}

/** One arc on the route, between two places in round order. */
export interface RouteLeg {
  from: string
  to: string
  /** The leg to the current round's place, still under way. */
  current: boolean
}

export interface Route {
  /** In the order the route first reaches them. */
  places: RoutePlace[]
  /** In round order. */
  legs: RouteLeg[]
}

/**
 * The route through the rounds, given oldest first. Finished rounds with no songs are skipped,
 * like on the ratings view. The current round is the last stop, songs or not.
 */
export function routeOf(
  rounds: [string, MapRound & { number: number }][],
  currentRoundId: string | null,
): Route {
  const stops = rounds.filter(
    ([id, round]) => id === currentRoundId || Object.keys(round.submissionStatus).length > 0,
  )
  const places = new Map<string, RoutePlace>()
  const legs: RouteLeg[] = []
  let previous: string | null = null

  for (const [id, round] of stops) {
    const current = id === currentRoundId
    const place = places.get(round.country) ?? {
      code: round.country,
      numbers: [],
      visited: false,
      current: false,
    }
    place.numbers.push(round.number)
    if (current) place.current = true
    else place.visited = true
    places.set(round.country, place)

    if (previous !== null && previous !== round.country) {
      legs.push({ from: previous, to: round.country, current })
    }
    previous = round.country
  }
  return { places: [...places.values()], legs }
}
