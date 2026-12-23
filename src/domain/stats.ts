import type { Country } from '@/data/country'
import { categoryScore, songScore, type Rating } from './rating'
import { roundOutcome } from './submission'
import type { Song } from './submission'

/** What the stats need from a round. */
export interface StatsRound {
  id: string
  number: number
  season: number
  country: string
  spinnerId: string
  spunAt: Date
  /** Countries re-rolled away at this spin. */
  rerolls: string[]
  submissionStatus: Record<string, { late: boolean }>
}

/** Which rounds the stats cover: one season, or every round. */
export type StatsFilter = number | 'all'

/** Key for a song in the songs map. */
export const songKey = (roundId: string, owner: string) => `${roundId}/${owner}`

/** The inputs every stat is worked out from. */
export interface StatsInput {
  /** Oldest first. */
  rounds: StatsRound[]
  /** The ratings that can be seen, by round id. */
  ratingsByRound: ReadonlyMap<string, Rating[]>
  /** The songs that can be read, by songKey. */
  songs: ReadonlyMap<string, Song>
}

export function filterRounds<R extends { season: number }>(rounds: R[], filter: StatsFilter): R[] {
  return filter === 'all' ? rounds : rounds.filter((r) => r.season === filter)
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const hasSongs = (r: Pick<StatsRound, 'submissionStatus'>) =>
  Object.keys(r.submissionStatus).length > 0

// --- Coverage ------------------------------------------------------------------------------

export interface Tally {
  name: string
  done: number
  total: number
}

export interface Coverage {
  done: number
  total: number
  continents: Tally[]
  /** Grouped under their continent, in the order continents are given. */
  subregions: (Tally & { continent: string })[]
}

/** Places with at least one song, out of `all`. A round nobody submitted to doesn't count. */
export function coverage(
  rounds: Pick<StatsRound, 'country' | 'submissionStatus'>[],
  all: Country[],
): Coverage {
  const done = new Set(rounds.filter(hasSongs).map((r) => r.country))
  const tally = <K extends string>(keyOf: (c: Country) => K) => {
    const map = new Map<K, Tally>()
    for (const c of all) {
      const key = keyOf(c)
      const t = map.get(key) ?? { name: key, done: 0, total: 0 }
      t.total += 1
      if (done.has(c.code)) t.done += 1
      map.set(key, t)
    }
    return map
  }
  const continents = [...tally((c) => c.continent).values()]
  const subregionsOf = tally((c) => `${c.continent}\u0000${c.subregion}`)
  const subregions = [...subregionsOf.values()]
    .map((t) => {
      const [continent, name] = t.name.split('\u0000')
      return { ...t, name, continent }
    })
    .sort(
      (a, b) =>
        continents.findIndex((c) => c.name === a.continent) -
          continents.findIndex((c) => c.name === b.continent) || a.name.localeCompare(b.name),
    )
  return {
    done: all.filter((c) => done.has(c.code)).length,
    total: all.length,
    continents,
    subregions,
  }
}

// --- Scored songs --------------------------------------------------------------------------

/** One rated song. `song` is missing until it has loaded. */
export interface ScoredSong {
  roundId: string
  number: number
  country: string
  owner: string
  score: number
  song: Song | undefined
}

/** Every song with a score, in round order. */
export function scoredSongs({ rounds, ratingsByRound, songs }: StatsInput): ScoredSong[] {
  return rounds.flatMap((r) => {
    const ratings = ratingsByRound.get(r.id) ?? []
    return Object.keys(r.submissionStatus).flatMap((owner) => {
      const score = songScore(ratings, owner)
      return score === null
        ? []
        : [
            {
              roundId: r.id,
              number: r.number,
              country: r.country,
              owner,
              score,
              song: songs.get(songKey(r.id, owner)),
            },
          ]
    })
  })
}

/** Highest score first; an earlier round wins a tie. */
const byScore = (a: ScoredSong, b: ScoredSong) => b.score - a.score || a.number - b.number

/** The best `n` songs. */
export function topSongs(input: StatsInput, n = 5): ScoredSong[] {
  return scoredSongs(input).sort(byScore).slice(0, n)
}

// --- Head to head --------------------------------------------------------------------------

/** Scores this close are a tie (averages of whole stars don't always come out exact). */
const EPSILON = 1e-9

/**
 * Who won each round: the best-scoring song, shared on a tie. A round needs two rated songs to
 * have a winner.
 */
export function roundWinners(input: StatsInput): Map<string, string[]> {
  const byRound = new Map<string, ScoredSong[]>()
  for (const s of scoredSongs(input)) byRound.set(s.roundId, [...(byRound.get(s.roundId) ?? []), s])
  const winners = new Map<string, string[]>()
  for (const [id, songs] of byRound) {
    if (songs.length < 2) continue
    const best = Math.max(...songs.map((s) => s.score))
    winners.set(
      id,
      songs.filter((s) => best - s.score < EPSILON).map((s) => s.owner),
    )
  }
  return winners
}

export interface CategoryAverage {
  id: string
  label: string
  score: number
}

export interface MemberScores {
  uid: string
  /** Songs with a score. */
  rated: number
  /** Average of their songs' scores. Null if none has been rated. */
  average: number | null
  /** Each category's average over their songs, in the order categories first appear. */
  categories: CategoryAverage[]
  wins: number
  best: ScoredSong | null
}

/**
 * Each member's results, in turn order, then anyone else who submitted. A category's label is
 * the one its ratings were saved with, so a renamed category keeps its old label on old songs.
 */
export function headToHead(input: StatsInput, memberIds: string[]): MemberScores[] {
  const scored = scoredSongs(input)
  const winners = roundWinners(input)
  const others = [...new Set(input.rounds.flatMap((r) => Object.keys(r.submissionStatus)))]
  const uids = [...memberIds, ...others.filter((u) => !memberIds.includes(u))]

  return uids.map((uid) => {
    const mine = scored.filter((s) => s.owner === uid)
    const categories = new Map<string, { label: string; scores: number[] }>()
    for (const s of mine) {
      const ratings = input.ratingsByRound.get(s.roundId) ?? []
      // This song's categories, as its raters saw them.
      const here = new Map<string, string>()
      for (const r of ratings) {
        if (r.scores[uid]) for (const c of r.categoriesSnapshot) here.set(c.id, c.label)
      }
      for (const [id, label] of here) {
        const score = categoryScore(ratings, uid, id)
        if (score === null) continue
        const entry = categories.get(id) ?? { label, scores: [] }
        entry.scores.push(score)
        categories.set(id, entry)
      }
    }
    return {
      uid,
      rated: mine.length,
      average: mine.length === 0 ? null : mean(mine.map((s) => s.score)),
      categories: [...categories].map(([id, { label, scores }]) => ({
        id,
        label,
        score: mean(scores),
      })),
      wins: [...winners.values()].filter((w) => w.includes(uid)).length,
      best: [...mine].sort(byScore)[0] ?? null,
    }
  })
}

// --- Reliability ---------------------------------------------------------------------------

export interface MemberReliability {
  uid: string
  onTime: number
  late: number
  missed: number
  rerolls: number
}

/**
 * Each member's on-time, late and missed counts over closed rounds (the current one isn't over,
 * so pass it in `open`), and the re-rolls they used as spinner, the current round's included.
 */
export function reliability(
  rounds: StatsRound[],
  open: string | null,
  memberIds: string[],
  joinedAt: (uid: string) => Date | null | undefined,
): MemberReliability[] {
  const result = new Map<string, MemberReliability>()
  const entry = (uid: string) => {
    if (!result.has(uid)) result.set(uid, { uid, onTime: 0, late: 0, missed: 0, rerolls: 0 })
    return result.get(uid)!
  }
  memberIds.forEach(entry)
  for (const r of rounds) {
    entry(r.spinnerId).rerolls += r.rerolls.length
    if (r.id === open) continue
    for (const o of roundOutcome(memberIds, r.submissionStatus, r.spunAt, joinedAt)) {
      const e = entry(o.uid)
      if (o.state === 'on-time') e.onTime += 1
      else if (o.state === 'late') e.late += 1
      else e.missed += 1
    }
  }
  return [...result.values()]
}

// --- Discovery -----------------------------------------------------------------------------

export interface Discovery {
  /** Most used first, then alphabetical. Tags are compared without case. */
  tags: { tag: string; count: number }[]
  /** Oldest decade first, e.g. 1970. */
  decades: { decade: number; count: number }[]
  /** By release year; the earlier round wins a tie. Null if no song has a year. */
  oldest: DatedSong | null
  newest: DatedSong | null
}

export interface DatedSong {
  roundId: string
  number: number
  country: string
  owner: string
  song: Song & { year: number }
}

/** Tags, decades and the oldest and newest finds, from the songs that can be read. */
export function discovery({ rounds, songs }: StatsInput, maxTags = 10): Discovery {
  const all = rounds.flatMap((r) =>
    Object.keys(r.submissionStatus).flatMap((owner) => {
      const song = songs.get(songKey(r.id, owner))
      return song ? [{ roundId: r.id, number: r.number, country: r.country, owner, song }] : []
    }),
  )

  const tags = new Map<string, number>()
  for (const { song } of all) {
    for (const tag of new Set(song.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))) {
      tags.set(tag, (tags.get(tag) ?? 0) + 1)
    }
  }

  const dated = all.filter((s): s is DatedSong => s.song.year !== null)
  const decades = new Map<number, number>()
  for (const { song } of dated) {
    const decade = Math.floor(song.year / 10) * 10
    decades.set(decade, (decades.get(decade) ?? 0) + 1)
  }
  const pick = (better: (a: number, b: number) => boolean) =>
    dated.reduce<DatedSong | null>(
      (best, s) => (best === null || better(s.song.year, best.song.year) ? s : best),
      null,
    )

  return {
    tags: [...tags]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
      .slice(0, maxTags),
    decades: [...decades]
      .map(([decade, count]) => ({ decade, count }))
      .sort((a, b) => a.decade - b.decade),
    oldest: pick((a, b) => a < b),
    newest: pick((a, b) => a > b),
  }
}
