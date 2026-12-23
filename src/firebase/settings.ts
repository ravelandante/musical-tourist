import { runTransaction } from 'firebase/firestore'
import {
  categoriesProblem,
  cleanCategories,
  DEFAULT_RATING_CATEGORIES,
  MAX_CATEGORY_LABEL,
  MAX_RATING_CATEGORIES,
  sameMembers,
  type CategoriesProblem,
  type RatingCategory,
} from '@/domain'
import { logActivity } from './activity'
import { db } from './index'
import { groupRef, type Group } from './model'

export class SettingsError extends Error {}

/**
 * Changes the turn order (any member). Whoever is up next stays up next, and the new order
 * carries on from them. Logged in the current round, if there is one.
 */
export function setTurnOrder(uid: string, order: string[]): Promise<void> {
  return runTransaction(db, async (tx) => {
    const { memberIds, state } = (await tx.get(groupRef())).data() as Group
    if (!sameMembers(order, memberIds)) {
      throw new SettingsError('The members have changed in the meantime. Cancel and try again.')
    }
    if (order.every((m, i) => m === memberIds[i])) return

    tx.update(groupRef(), { memberIds: order })
    if (state.currentRoundId) logActivity(tx, state.currentRoundId, uid, 'turn-order', {})
  })
}

/**
 * Changes the rating categories (admins only: the rules refuse anyone else). Rounds already spun
 * keep the ones they were spun with. A renamed category keeps its id, and so its scores in Stats.
 * Logged in the current round, if there is one.
 */
export function setRatingCategories(uid: string, categories: RatingCategory[]): Promise<void> {
  return runTransaction(db, async (tx) => {
    const { config, state } = (await tx.get(groupRef())).data() as Group
    const next = cleanCategories(categories)
    const problem = categoriesProblem(next)
    if (problem) throw new SettingsError(CATEGORIES_PROBLEMS[problem])
    const before = config.ratingCategories ?? DEFAULT_RATING_CATEGORIES
    if (
      next.length === before.length &&
      next.every((c, i) => c.id === before[i].id && c.label === before[i].label)
    ) {
      return
    }

    tx.update(groupRef(), { 'config.ratingCategories': next })
    if (state.currentRoundId) logActivity(tx, state.currentRoundId, uid, 'categories', {})
  })
}

const CATEGORIES_PROBLEMS: Record<CategoriesProblem, string> = {
  count: `There can be 1 to ${MAX_RATING_CATEGORIES} categories`,
  unnamed: 'Every category needs a name',
  'too-long': `A name can be at most ${MAX_CATEGORY_LABEL} characters`,
  duplicate: 'Two categories have the same name',
}
