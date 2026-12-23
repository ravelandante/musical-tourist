import { runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore'
import { countries } from '@/data/countries'
import {
  DEFAULT_RATING_CATEGORIES,
  drawPool,
  nextRoundId,
  nextSpinner,
  pickCountry,
  seasonOf,
  spinLock,
  wheelSlices,
  type MemberSeason,
  type WheelSlice,
} from '@/domain'
import { logActivity } from './activity'
import { db } from './index'
import { groupRef, memberSeasonRef, roundRef, type Group, type Round } from './model'

const ALL_CODES = countries.map((c) => c.code)

export type SpinErrorReason = 'not-your-turn' | 'face-down' | 'no-songs'

const MESSAGES: Record<SpinErrorReason, string> = {
  'not-your-turn': "It's not your turn to spin",
  'face-down': 'Some cards are still face down',
  'no-songs': 'No songs are in yet: the spin unlocks at the deadline',
}

export class SpinError extends Error {
  readonly reason: SpinErrorReason

  constructor(reason: SpinErrorReason) {
    super(MESSAGES[reason])
    this.reason = reason
  }
}

export interface SpinResult {
  roundId: string
  country: string
  /** The wheel the country was drawn from, for the animation to land on. */
  slices: WheelSlice[]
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
      const lock = spinLock({ ...current, deadline: current.deadline.toDate() }, new Date())
      if (lock) throw new SpinError(lock)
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
      ratingCategories: group.config.ratingCategories ?? DEFAULT_RATING_CATEGORIES,
    })
    tx.update(groupRef(), {
      state: {
        currentRoundId: roundId,
        nextSpinnerId: nextSpinner(memberIds, uid),
        cycle: refilled ? state.cycle + 1 : state.cycle,
        playedThisCycle: refilled ? [country] : [...state.playedThisCycle, country],
      },
    })
    logActivity(tx, roundId, uid, 'spin', { country })
    return { roundId, country, slices: wheelSlices(countries, state.playedThisCycle, rejected) }
  })
}
