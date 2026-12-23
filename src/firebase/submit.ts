import { runTransaction, serverTimestamp } from 'firebase/firestore'
import { songChanged, type Song } from '@/domain'
import { logActivity } from './activity'
import { db } from './index'
import { groupRef, roundRef, submissionRef, type Group, type Round, type Submission } from './model'

export type SubmitErrorReason = 'round-closed' | 'flipped' | 'not-flipped'

const MESSAGES: Record<SubmitErrorReason, string> = {
  'round-closed': 'This round has closed: the next country has been spun',
  flipped: "Your card has been flipped, so the song can't be changed now",
  'not-flipped': "Your card hasn't been flipped, so edit the song instead",
}

export class SubmitError extends Error {
  readonly reason: SubmitErrorReason

  constructor(reason: SubmitErrorReason) {
    super(MESSAGES[reason])
    this.reason = reason
  }
}

export interface SubmitResult {
  created: boolean
  /** Whether the submission counts as late after this save. */
  late: boolean
}

/**
 * Saves the member's song for a round. A first submission also writes their status entry; an
 * edit that changes the song after the deadline re-marks it late. Other edits leave the status
 * alone. The rules work out lateness from the server's clock; the flag written here must match.
 */
export function saveSubmission(uid: string, roundId: string, song: Song): Promise<SubmitResult> {
  return runTransaction(db, async (tx) => {
    const group = (await tx.get(groupRef())).data() as Group
    if (group.state.currentRoundId !== roundId) throw new SubmitError('round-closed')
    const round = (await tx.get(roundRef(roundId))).data() as Round
    const existing = await tx.get(submissionRef(roundId, uid))

    const late = Date.now() > round.deadline.toMillis()
    const status = { at: serverTimestamp(), late }

    if (!existing.exists()) {
      tx.set(submissionRef(roundId, uid), { ...song, edited: false })
      tx.update(roundRef(roundId), { [`submissionStatus.${uid}`]: status })
      logActivity(tx, roundId, uid, 'submit', { late })
      return { created: true, late }
    }

    const before = existing.data() as Submission
    if (before.flippedAt) throw new SubmitError('flipped')
    tx.update(submissionRef(roundId, uid), { ...song })
    if (late && songChanged(before, song)) {
      tx.update(roundRef(roundId), { [`submissionStatus.${uid}`]: status })
      logActivity(tx, roundId, uid, 'late-edit', {})
      return { created: false, late: true }
    }
    return { created: false, late: round.submissionStatus[uid]?.late ?? late }
  })
}

/**
 * Replaces the link of the member's own flipped song, in any round, and marks it as edited. Its
 * on time or late status stays as it was. Saving the link it already has does nothing.
 */
export function fixLink(uid: string, roundId: string, link: string): Promise<void> {
  return runTransaction(db, async (tx) => {
    const song = (await tx.get(submissionRef(roundId, uid))).data() as Submission | undefined
    if (!song?.flippedAt) throw new SubmitError('not-flipped')
    if (song.link === link) return
    tx.update(submissionRef(roundId, uid), { link, edited: true })
    logActivity(tx, roundId, uid, 'link-fix', {})
  })
}
