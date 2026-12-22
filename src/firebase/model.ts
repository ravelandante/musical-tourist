import { collection, doc, type Timestamp } from 'firebase/firestore'
import type { GroupConfig } from '@/domain'
import { db, groupId } from './index'

/** `groups/{groupId}`, as far as the app uses it so far. */
export interface Group {
  name: string
  timezone: string
  /** Also the turn order. */
  memberIds: string[]
  config: GroupConfig
  state: {
    currentRoundId: string | null
    nextSpinnerId: string
    cycle: number
    playedThisCycle: string[]
  }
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

export const groupRef = () => doc(db, 'groups', groupId)
export const membersRef = () => collection(db, 'groups', groupId, 'members')
export const memberRef = (uid: string) => doc(db, 'groups', groupId, 'members', uid)
export const inviteRef = (token: string) => doc(db, 'groups', groupId, 'invites', token)
