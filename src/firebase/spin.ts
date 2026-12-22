import { runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore'
import { countries } from '@/data/countries'
import {
  drawPool,
  isRoundDone,
  nextRoundId,
  nextSpinner,
  pickCountry,
  seasonOf,
  type MemberSeason,
} from '@/domain'
import { db } from './index'
import { groupRef, memberSeasonRef, roundRef, type Group, type Round } from './model'

const ALL_CODES = countries.map((c) => c.code)

export type SpinErrorReason = 'not-your-turn' | 'round-not-done'

export class SpinError extends Error {
  readonly reason: SpinErrorReason

  constructor(reason: SpinErrorReason) {
    super(
      reason === 'not-your-turn' ? "It's not your turn to spin" : 'Some cards are still face down',
    )
    this.reason = reason
  }
}

export interface SpinResult {
  roundId: string
  country: string
}

/**
 * Spins: draws a country from the spinner's pool and creates the next round, moving the group
 * state on in the same transaction. The rules check the pair against each other.
 */
export function spin(uid: string, deadline: Date): Promise<SpinResult> {
  return runTransaction(db, async (tx) => {
    const group = (await tx.get(groupRef())).data() as Group
    const { state, memberIds } = group
    if (state.nextSpinnerId !== uid) throw new SpinError('not-your-turn')

    if (state.currentRoundId !== null) {
      const current = (await tx.get(roundRef(state.currentRoundId))).data() as Round
      if (!isRoundDone(current)) throw new SpinError('round-not-done')
    }

    const season = seasonOf(new Date(), group.timezone)
    const seasonSnap = await tx.get(memberSeasonRef(season, uid))
    const rejected = seasonSnap.exists() ? (seasonSnap.data() as MemberSeason).rejected : []

    const { pool, refilled } = drawPool(ALL_CODES, state.playedThisCycle, rejected)
    const country = pickCountry(pool)
    const roundId = nextRoundId(state.currentRoundId)

    tx.set(roundRef(roundId), {
      number: Number(roundId),
      season,
      spinnerId: uid,
      turnIndex: memberIds.indexOf(uid),
      spunAt: serverTimestamp(),
      deadline: Timestamp.fromDate(deadline),
      country,
      rerolls: [],
      submissionStatus: {},
      flipped: {},
      ratedBy: {},
      ratingsRevealed: false,
    })
    tx.update(groupRef(), {
      state: {
        currentRoundId: roundId,
        nextSpinnerId: nextSpinner(memberIds, uid),
        cycle: refilled ? state.cycle + 1 : state.cycle,
        playedThisCycle: refilled ? [country] : [...state.playedThisCycle, country],
      },
    })
    return { roundId, country }
  })
}
