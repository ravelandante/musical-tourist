import { collection, doc, serverTimestamp, type Transaction } from 'firebase/firestore'
import type { ActivityPayloads, ActivityType } from '@/domain'
import { db, groupId } from './index'

export const activityRef = (roundId: string) =>
  collection(db, 'groups', groupId, 'rounds', roundId, 'activity')

/** Adds an entry to the round's activity log, as part of the action's own transaction. */
export function logActivity<T extends ActivityType>(
  tx: Transaction,
  roundId: string,
  actorId: string,
  type: T,
  payload: ActivityPayloads[T],
): void {
  tx.set(doc(activityRef(roundId)), { type, actorId, at: serverTimestamp(), payload })
}
