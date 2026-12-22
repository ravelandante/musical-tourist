import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { Timestamp, type Firestore } from 'firebase/firestore'

export const PROJECT_ID = 'demo-musical-tourist'
export const G = 'test-group'
const DAY_MS = 24 * 60 * 60 * 1000

export async function setupEnv(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  })
}

/** A group with one member (alice) and a few invites in different states. */
export async function seed(env: RulesTestEnvironment) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await db.doc(`groups/${G}`).set({
      name: 'Test group',
      timezone: 'Africa/Johannesburg',
      memberIds: ['alice'],
      config: { rerollsPerSeason: 5, rerollWindowMins: 60, minDeadlineDays: 3 },
      state: { currentRoundId: null, nextSpinnerId: 'alice', cycle: 1, playedThisCycle: [] },
    })
    await db.doc(`groups/${G}/members/alice`).set({
      displayName: 'Alice',
      colour: '#c0392b',
      joinedAt: Timestamp.now(),
    })
    const invites = db.collection(`groups/${G}/invites`)
    await invites.doc('fresh').set({ createdBy: 'alice', createdAt: Timestamp.now() })
    await invites.doc('fresh2').set({ createdBy: 'alice', createdAt: Timestamp.now() })
    await invites.doc('used').set({
      createdBy: 'alice',
      createdAt: Timestamp.now(),
      usedBy: 'bob',
      usedAt: Timestamp.now(),
    })
    await invites.doc('expired').set({
      createdBy: 'alice',
      createdAt: Timestamp.fromMillis(Date.now() - 8 * DAY_MS),
    })
  })
}

/** The modular SDK accepts the test contexts' Firestore; only the types differ. */
export function dbAs(env: RulesTestEnvironment, uid: string | null): Firestore {
  const ctx = uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()
  return ctx.firestore() as unknown as Firestore
}
