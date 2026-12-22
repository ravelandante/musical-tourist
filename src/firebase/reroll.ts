import { runTransaction, serverTimestamp } from 'firebase/firestore'
import { countries } from '@/data/countries'
import {
  canReroll,
  drawPool,
  pickCountry,
  wheelSlices,
  type MemberSeason,
  type RerollCheck,
  type WheelSlice,
} from '@/domain'
import { logActivity } from './activity'
import { db } from './index'
import { groupRef, memberSeasonRef, roundRef, type Group, type Round } from './model'

const ALL_CODES = countries.map((c) => c.code)

export type RerollErrorReason = Extract<RerollCheck, { ok: false }>['reason'] | 'no-round'

const MESSAGES: Record<RerollErrorReason, string> = {
  'no-round': 'There is no round to re-roll',
  'not-spinner': 'Only the spinner can re-roll',
  'window-closed': 'The re-roll window has closed',
  'has-submissions': 'Someone has already submitted for this country',
  'no-rerolls-left': 'No re-rolls left this season',
}

export class RerollError extends Error {
  readonly reason: RerollErrorReason

  constructor(reason: RerollErrorReason) {
    super(MESSAGES[reason])
    this.reason = reason
  }
}

/**
 * Re-rolls the current round: draws a new country, rejects the old one for the spinner this
 * season, and puts it back into everyone else's pool. One transaction; the rules check the three
 * writes against each other.
 */
export function reroll(uid: string): Promise<{ country: string; slices: WheelSlice[] }> {
  return runTransaction(db, async (tx) => {
    const group = (await tx.get(groupRef())).data() as Group
    const roundId = group.state.currentRoundId
    if (roundId === null) throw new RerollError('no-round')
    const round = (await tx.get(roundRef(roundId))).data() as Round

    const seasonRef = memberSeasonRef(round.season, uid)
    const seasonSnap = await tx.get(seasonRef)
    const memberSeason = seasonSnap.exists() ? (seasonSnap.data() as MemberSeason) : undefined

    const check = canReroll(
      { ...round, spunAt: round.spunAt.toDate() },
      uid,
      new Date(),
      memberSeason,
      group.config,
    )
    if (!check.ok) throw new RerollError(check.reason)

    const old = round.country
    const played = group.state.playedThisCycle.filter((c) => c !== old)
    const rejected = [...(memberSeason?.rejected ?? []), old]
    const country = pickCountry(drawPool(ALL_CODES, played, rejected).pool)

    tx.update(roundRef(roundId), {
      country,
      rerolls: [...round.rerolls, old],
      lastRerolledAt: serverTimestamp(),
    })
    tx.set(seasonRef, { rerollsUsed: (memberSeason?.rerollsUsed ?? 0) + 1, rejected })
    tx.update(groupRef(), { 'state.playedThisCycle': [...played, country] })
    logActivity(tx, roundId, uid, 'reroll', { from: old, to: country })
    return { country, slices: wheelSlices(countries, played, rejected) }
  })
}
