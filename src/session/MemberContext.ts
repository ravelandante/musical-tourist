import type { User } from 'firebase/auth'
import { createContext, useContext } from 'react'
import type { Group } from '@/firebase/model'

export interface MemberSession {
  user: User
  group: Group
}

export const MemberContext = createContext<MemberSession | null>(null)

/** The signed-in member and their group. Only usable inside the member-only pages. */
export function useMember(): MemberSession {
  const session = useContext(MemberContext)
  if (!session) throw new Error('useMember() used outside the member pages')
  return session
}
