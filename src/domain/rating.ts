import { allCardsFlipped, type RoundProgress } from '@/domain/round'

/** One rating category, as stored in `group.config.ratingCategories`. */
export interface RatingCategory {
  id: string
  label: string
}

/** Used when the group's config has none. Keep in sync with defaultCategories() in the rules. */
export const DEFAULT_RATING_CATEGORIES: RatingCategory[] = [
  { id: 'vibe', label: 'Vibe' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'place', label: 'Sense of place' },
  { id: 'replay', label: 'Replay' },
]

/** The rules check scores one by one, so they cap how many songs and categories a rating has. */
export const MAX_RATED_SONGS = 8
export const MAX_RATING_CATEGORIES = 8
export const MAX_CATEGORY_LABEL = 30

/** Categories as they're saved: labels trimmed, with single spaces. */
export function cleanCategories(categories: RatingCategory[]): RatingCategory[] {
  return categories.map(({ id, label }) => ({ id, label: label.trim().replace(/\s+/g, ' ') }))
}

export type CategoriesProblem = 'count' | 'unnamed' | 'too-long' | 'duplicate'

/**
 * Why cleaned categories can't be saved, or null if they can. Keep in sync with
 * validCategories() in the rules.
 */
export function categoriesProblem(categories: RatingCategory[]): CategoriesProblem | null {
  if (categories.length < 1 || categories.length > MAX_RATING_CATEGORIES) return 'count'
  if (categories.some((c) => c.label === '')) return 'unnamed'
  if (categories.some((c) => c.label.length > MAX_CATEGORY_LABEL)) return 'too-long'
  const distinct = (xs: string[]) => new Set(xs).size === xs.length
  if (!distinct(categories.map((c) => c.label.toLowerCase()))) return 'duplicate'
  if (!distinct(categories.map((c) => c.id))) return 'duplicate'
  return null
}

/** One rater's stars: song owner's uid → category id → 1..5. */
export type Scores = Record<string, Record<string, number>>

/** `groups/{g}/rounds/{r}/ratings/{raterUid}` */
export interface Rating {
  scores: Scores
  /** The round's categories when this rating was first saved. */
  categoriesSnapshot: RatingCategory[]
}

export interface RatingRound extends RoundProgress {
  ratedBy: Record<string, unknown>
  ratingsRevealed: boolean
}

/**
 * The categories a round is rated in, copied from the config at the spin so that later changes
 * only reach new rounds. Rounds spun before that was recorded use the defaults. Mirrors
 * roundCategories() in the rules.
 */
export function roundCategories(round: { ratingCategories?: RatingCategory[] }): RatingCategory[] {
  return round.ratingCategories ?? DEFAULT_RATING_CATEGORIES
}

/** Rating opens once there are songs and every card has been flipped. */
export function ratingOpen(round: RoundProgress): boolean {
  return Object.keys(round.submissionStatus).length > 0 && allCardsFlipped(round)
}

/** The songs `rater` rates: everyone else's who submitted, in turn order. */
export function ratingTargets(
  memberIds: string[],
  submissionStatus: Record<string, unknown>,
  rater: string,
): string[] {
  const uids = [
    ...memberIds,
    ...Object.keys(submissionStatus).filter((u) => !memberIds.includes(u)),
  ]
  return uids.filter((uid) => uid !== rater && uid in submissionStatus)
}

/** A whole star count from 1 to 5. */
export function isStar(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 5
}

/** Every target song has a star count in every category, and nothing else. */
export function scoresComplete(
  scores: Scores,
  targets: string[],
  categories: RatingCategory[],
): boolean {
  const sameKeys = (keys: string[], want: string[]) =>
    keys.length === want.length && want.every((k) => keys.includes(k))
  const ids = categories.map((c) => c.id)
  return (
    sameKeys(Object.keys(scores), targets) &&
    targets.every(
      (t) => sameKeys(Object.keys(scores[t]), ids) && ids.every((id) => isStar(scores[t][id])),
    )
  )
}

/** How many of the target songs have a star count in every category. */
export function ratedCount(
  scores: Scores,
  targets: string[],
  categories: RatingCategory[],
): number {
  return targets.filter((t) => categories.every((c) => isStar(scores[t]?.[c.id]))).length
}

/** Everyone who submitted has rated. */
export function everyoneRated(round: RatingRound): boolean {
  return Object.keys(round.submissionStatus).every((uid) => uid in round.ratedBy)
}

/**
 * Whether members can see each other's ratings: once everyone who submitted has rated, or once
 * the round is over (the next spin reveals them even if someone never rated).
 */
export function ratingsVisible(round: RatingRound, isCurrentRound: boolean): boolean {
  return round.ratingsRevealed || !isCurrentRound
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

/**
 * A song's score: each rater's average across their categories, averaged across raters. Null
 * if nobody has rated it.
 */
export function songScore(ratings: Rating[], owner: string): number | null {
  const perRater = ratings
    .map((r) => r.scores[owner])
    .filter((s) => s && Object.keys(s).length > 0)
    .map((s) => mean(Object.values(s)))
  return perRater.length === 0 ? null : mean(perRater)
}

/** A song's average in one category across raters. Null if nobody has scored it there. */
export function categoryScore(ratings: Rating[], owner: string, categoryId: string): number | null {
  const stars = ratings
    .map((r) => r.scores[owner]?.[categoryId])
    .filter((s): s is number => s !== undefined)
  return stars.length === 0 ? null : mean(stars)
}

/**
 * The round's best find: the owner of the top-scoring song, or several if they tie. None when
 * fewer than two songs have scores, since there's nothing to beat.
 */
export function bestFinds(ratings: Rating[], owners: string[]): string[] {
  const scored = owners
    .map((owner) => ({ owner, score: songScore(ratings, owner) }))
    .filter((s): s is { owner: string; score: number } => s.score !== null)
  if (scored.length < 2) return []
  const top = Math.max(...scored.map((s) => s.score))
  return scored.filter((s) => top - s.score < 1e-9).map((s) => s.owner)
}
