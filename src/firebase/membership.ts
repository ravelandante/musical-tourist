import {
  arrayUnion,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { newInviteToken } from '@/domain'
import { db } from './index'
import { groupRef, inviteRef, memberRef, type Invite } from './model'

export interface Profile {
  displayName: string
  colour: string
}

/** Creates a one-time invite and returns its token. */
export async function createInvite(uid: string): Promise<string> {
  const token = newInviteToken()
  await setDoc(inviteRef(token), { createdBy: uid, createdAt: serverTimestamp() })
  return token
}

export function inviteUrl(token: string): string {
  return `${window.location.origin}/join/${token}`
}

/** The invite, or null if there's no such token. */
export async function fetchInvite(token: string): Promise<Invite | null> {
  const snap = await getDoc(inviteRef(token))
  return snap.exists() ? (snap.data() as Invite) : null
}

/**
 * Joins the group. One batch, because the rules check the three writes against each other:
 * the invite marked used, the joiner appended to the turn order, and their member doc.
 */
export function redeemInvite(uid: string, token: string, profile: Profile) {
  const batch = writeBatch(db)
  batch.update(inviteRef(token), { usedBy: uid, usedAt: serverTimestamp() })
  batch.update(groupRef(), { memberIds: arrayUnion(uid) })
  batch.set(memberRef(uid), { ...profile, joinedAt: serverTimestamp(), joinedVia: token })
  return batch.commit()
}

export function updateProfile(uid: string, profile: Profile) {
  return updateDoc(memberRef(uid), { ...profile })
}
