/**
 * Seeds the local emulators with a group and two fake members, the first of them an admin.
 * Safe to re-run: every write is an overwrite.
 *
 * Usage: `npm run seed` (with `npm run emulators` or `npm run dev` running).
 */
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

const PROJECT_ID = 'musical-tourist'
const GROUP_ID = 'dev-group'

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error(
    'Refusing to seed: FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST must both be set.\n' +
      'Run this with `npm run seed`, which only ever targets the local emulators.',
  )
  process.exit(1)
}

const members = [
  { uid: 'alice', displayName: 'Alice', email: 'alice@example.com', colour: '#c0392b' },
  { uid: 'bob', displayName: 'Bob', email: 'bob@example.com', colour: '#2471a3' },
]

initializeApp({ projectId: PROJECT_ID })
const auth = getAuth()
const db = getFirestore()

async function upsertUser(m: (typeof members)[number]) {
  try {
    await auth.deleteUser(m.uid)
  } catch {
    // didn't exist yet
  }
  await auth.importUsers([
    {
      uid: m.uid,
      email: m.email,
      emailVerified: true,
      displayName: m.displayName,
      providerData: [
        {
          providerId: 'google.com',
          uid: `google-${m.uid}`,
          email: m.email,
          displayName: m.displayName,
        },
      ],
    },
  ])
}

async function main() {
  for (const m of members) await upsertUser(m)

  const group = db.doc(`groups/${GROUP_ID}`)
  // Start from no rounds, so the first spin creates round 1 again.
  await db.recursiveDelete(group.collection('rounds'))
  await db.recursiveDelete(group.collection('seasons'))
  const batch = db.batch()
  batch.set(group, {
    name: 'Dev group',
    timezone: 'Africa/Johannesburg',
    memberIds: members.map((m) => m.uid),
    // Alice can use the Admin page; Bob can't.
    adminIds: [members[0].uid],
    config: {
      rerollsPerSeason: 5,
      rerollWindowMins: 60,
      minDeadlineDays: 3,
      ratingCategories: [
        { id: 'vibe', label: 'Vibe' },
        { id: 'discovery', label: 'Discovery' },
        { id: 'place', label: 'Sense of place' },
        { id: 'replay', label: 'Replay' },
      ],
    },
    state: {
      currentRoundId: null,
      nextSpinnerId: members[0].uid,
      cycle: 1,
      playedThisCycle: [],
    },
  })
  for (const m of members) {
    batch.set(group.collection('members').doc(m.uid), {
      displayName: m.displayName,
      colour: m.colour,
      joinedAt: FieldValue.serverTimestamp(),
    })
  }
  await batch.commit()

  console.log(
    `Seeded groups/${GROUP_ID} with members: ${members.map((m) => m.displayName).join(', ')}`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
