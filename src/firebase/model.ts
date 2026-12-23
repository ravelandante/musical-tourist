import { collection, doc, type Timestamp } from 'firebase/firestore'
import type { GroupConfig, MemberSeason, Rating, RatingCategory, Song } from '@/domain'
import { db, groupId } from './index'

/** `groups/{groupId}`, as far as the app uses it so far. */
export interface Group {
  name: string
  timezone: string
  /** Also the turn order. */
  memberIds: string[]
  /**
   * Members who can correct rounds from the Admin page. Set by hand in the Firebase console:
   * the rules let nobody change it from the app. Absent means no admins.
   */
  adminIds?: string[]
  config: GroupConfig
  state: {
    currentRoundId: string | null
    nextSpinnerId: string
    cycle: number
    playedThisCycle: string[]
  }
}

/** Whether a member can use the Admin page. Mirrors isAdmin() in firestore.rules. */
export function isAdmin(group: Pick<Group, 'adminIds'>, uid: string): boolean {
  return group.adminIds?.includes(uid) ?? false
}

/** `groups/{g}/members/{uid}` */
export interface Member {
  displayName: string
  colour: string
  joinedAt: Timestamp | null
  /** The invite token used to join. Absent for the founding member. */
  joinedVia?: string
}

/** `groups/{g}/invites/{token}` */
export interface Invite {
  createdBy: string
  createdAt: Timestamp | null
  usedBy?: string
  usedAt?: Timestamp
}

/** `groups/{g}/rounds/{roundId}`, where the id is the round number. */
export interface Round {
  number: number
  season: number
  spinnerId: string
  /** The spinner's position in `memberIds` at the spin (the rules can't look it up). */
  turnIndex: number
  spunAt: Timestamp
  deadline: Timestamp
  /** ISO code. */
  country: string
  /** Countries re-rolled away, oldest first. */
  rerolls: string[]
  /** Set by the server on each re-roll (an array can't hold server timestamps). */
  lastRerolledAt?: Timestamp
  /** Who has submitted (never what). */
  submissionStatus: Record<string, { at: Timestamp; late: boolean }>
  flipped: Record<string, true>
  ratedBy: Record<string, true>
  ratingsRevealed: boolean
  /** The config's at the spin. Missing on older rounds: read it with roundCategories(). */
  ratingCategories?: RatingCategory[]
}

/** `groups/{g}/rounds/{r}/submissions/{uid}`: readable by its owner until flipped. */
export interface Submission extends Song {
  /** Set when the link is fixed after the flip, for good. */
  edited: boolean
  flippedAt?: Timestamp
}

export type { MemberSeason, Rating }

export const groupRef = () => doc(db, 'groups', groupId)
export const membersRef = () => collection(db, 'groups', groupId, 'members')
export const memberRef = (uid: string) => doc(db, 'groups', groupId, 'members', uid)
export const inviteRef = (token: string) => doc(db, 'groups', groupId, 'invites', token)
export const roundRef = (roundId: string) => doc(db, 'groups', groupId, 'rounds', roundId)
export const memberSeasonRef = (season: number, uid: string) =>
  doc(db, 'groups', groupId, 'seasons', String(season), 'memberSeason', uid)
export const submissionRef = (roundId: string, uid: string) =>
  doc(db, 'groups', groupId, 'rounds', roundId, 'submissions', uid)
export const ratingRef = (roundId: string, uid: string) =>
  doc(db, 'groups', groupId, 'rounds', roundId, 'ratings', uid)
export const ratingsRef = (roundId: string) =>
  collection(db, 'groups', groupId, 'rounds', roundId, 'ratings')
export const roundsRef = () => collection(db, 'groups', groupId, 'rounds')
