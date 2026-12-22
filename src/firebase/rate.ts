import { runTransaction } from 'firebase/firestore'
import {
  DEFAULT_RATING_CATEGORIES,
  everyoneRated,
  ratingOpen,
  ratingTargets,
  scoresComplete,
  type Rating,
  type Scores,
} from '@/domain'
import { logActivity } from './activity'
import { db } from './index'
import { groupRef, ratingRef, roundRef, type Group, type Round } from './model'

export class RatingError extends Error {}

/**
 * Saves `uid`'s stars for every other song in the round. The first save also marks them as
 * having rated, and whoever completes the set reveals everyone's ratings. A rating keeps the
 * categories it was first saved with.
 */
export function saveRatings(roundId: string, uid: string, scores: Scores): Promise<void> {
  return runTransaction(db, async (tx) => {
    const group = (await tx.get(groupRef())).data() as Group
    const round = (await tx.get(roundRef(roundId))).data() as Round
    const existing = await tx.get(ratingRef(roundId, uid))
    if (!ratingOpen(round)) throw new RatingError('Rating opens once every card is flipped')

    const categories = existing.exists()
      ? (existing.data() as Rating).categoriesSnapshot
      : (group.config.ratingCategories ?? DEFAULT_RATING_CATEGORIES)
    const targets = ratingTargets(group.memberIds, round.submissionStatus, uid)
    if (!scoresComplete(scores, targets, categories)) {
      throw new RatingError('Give every song a score in every category')
    }

    tx.set(ratingRef(roundId, uid), { scores, categoriesSnapshot: categories } satisfies Rating)
    const ratedBy = { ...round.ratedBy, [uid]: true as const }
    const update: Record<string, unknown> = {}
    if (!round.ratedBy[uid]) {
      update[`ratedBy.${uid}`] = true
      logActivity(tx, roundId, uid, 'rate', {})
    }
    if (!round.ratingsRevealed && everyoneRated({ ...round, ratedBy })) {
      update.ratingsRevealed = true
    }
    if (Object.keys(update).length > 0) tx.update(roundRef(roundId), update)
  })
}
