import { runTransaction } from 'firebase/firestore'
import { logActivity } from './activity'
import { db } from './index'
import { groupRef, type Group } from './model'

/**
 * Makes `nextId` the next spinner (admins only: the rules refuse anyone else). The turn order
 * carries on from them. Logged in the current round, if there is one.
 */
export function setNextSpinner(uid: string, nextId: string): Promise<void> {
  return runTransaction(db, async (tx) => {
    const group = (await tx.get(groupRef())).data() as Group
    const from = group.state.nextSpinnerId
    if (from === nextId) return

    tx.update(groupRef(), { 'state.nextSpinnerId': nextId })
    if (group.state.currentRoundId) {
      logActivity(tx, group.state.currentRoundId, uid, 'next-spinner', { from, to: nextId })
    }
  })
}
