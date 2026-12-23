import { runTransaction } from 'firebase/firestore'
import { sameMembers } from '@/domain'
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
