import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { dbAs, G, seed, setupEnv } from './helpers.ts'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await setupEnv()
})
afterAll(async () => {
  await env.cleanup()
})
beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
})

const profile = { displayName: 'Carol', colour: '#2471a3' }

interface JoinOptions {
  /** The invite the batch marks as used. */
  token?: string
  /** The invite named on the member doc (defaults to `token`). */
  joinedVia?: string
  /** The memberIds written to the group. Defaults to appending the joiner. */
  memberIds?: string[]
  memberUid?: string
  skip?: 'invite' | 'group' | 'member'
  extraGroupFields?: Record<string, unknown>
}

/** The batch the app runs to redeem an invite, with knobs for breaking it. */
function joinBatch(db: Firestore, uid: string, opts: JoinOptions = {}) {
  const token = opts.token ?? 'fresh'
  const batch = writeBatch(db)
  if (opts.skip !== 'invite') {
    batch.update(doc(db, `groups/${G}/invites/${token}`), {
      usedBy: uid,
      usedAt: serverTimestamp(),
    })
  }
  if (opts.skip !== 'group') {
    batch.update(doc(db, `groups/${G}`), {
      memberIds: opts.memberIds ?? arrayUnion(uid),
      ...opts.extraGroupFields,
    })
  }
  if (opts.skip !== 'member') {
    batch.set(doc(db, `groups/${G}/members/${opts.memberUid ?? uid}`), {
      ...profile,
      joinedAt: serverTimestamp(),
      joinedVia: opts.joinedVia ?? token,
    })
  }
  return batch.commit()
}

describe('reading', () => {
  it('denies everything to signed-out users', async () => {
    const db = dbAs(env, null)
    await assertFails(getDoc(doc(db, `groups/${G}`)))
    await assertFails(getDoc(doc(db, `groups/${G}/members/alice`)))
    await assertFails(getDoc(doc(db, `groups/${G}/invites/fresh`)))
  })

  it('denies the group, members and invite list to non-members', async () => {
    const db = dbAs(env, 'carol')
    await assertFails(getDoc(doc(db, `groups/${G}`)))
    await assertFails(getDoc(doc(db, `groups/${G}/members/alice`)))
    await assertFails(getDocs(collection(db, `groups/${G}/members`)))
    await assertFails(getDocs(collection(db, `groups/${G}/invites`)))
  })

  it('lets a non-member look up a single invite by its token', async () => {
    await assertSucceeds(getDoc(doc(dbAs(env, 'carol'), `groups/${G}/invites/fresh`)))
  })

  it('lets members read the group, members and invites', async () => {
    const db = dbAs(env, 'alice')
    await assertSucceeds(getDoc(doc(db, `groups/${G}`)))
    await assertSucceeds(getDocs(collection(db, `groups/${G}/members`)))
    await assertSucceeds(getDocs(collection(db, `groups/${G}/invites`)))
  })
})

describe('creating invites', () => {
  const invite = (db: Firestore, data: Record<string, unknown>) =>
    setDoc(doc(db, `groups/${G}/invites/new-token`), data)

  it('lets a member create an invite', async () => {
    const db = dbAs(env, 'alice')
    await assertSucceeds(invite(db, { createdBy: 'alice', createdAt: serverTimestamp() }))
  })

  it('denies non-members', async () => {
    const db = dbAs(env, 'carol')
    await assertFails(invite(db, { createdBy: 'carol', createdAt: serverTimestamp() }))
  })

  it('denies an invite on behalf of someone else', async () => {
    const db = dbAs(env, 'alice')
    await assertFails(invite(db, { createdBy: 'bob', createdAt: serverTimestamp() }))
  })

  it('denies a client-chosen creation time (it would dodge the expiry)', async () => {
    const db = dbAs(env, 'alice')
    await assertFails(invite(db, { createdBy: 'alice', createdAt: Timestamp.now() }))
  })

  it('denies an invite created already used', async () => {
    const db = dbAs(env, 'alice')
    await assertFails(
      invite(db, { createdBy: 'alice', createdAt: serverTimestamp(), usedBy: 'carol' }),
    )
  })
})

describe('joining with an invite', () => {
  it('lets a non-member join with a fresh invite', async () => {
    const db = dbAs(env, 'carol')
    await assertSucceeds(joinBatch(db, 'carol'))
    await assertSucceeds(getDoc(doc(db, `groups/${G}`)))
  })

  it('makes the invite one-time', async () => {
    await assertSucceeds(joinBatch(dbAs(env, 'carol'), 'carol'))
    await assertFails(joinBatch(dbAs(env, 'dave'), 'dave'))
  })

  it('denies an already used invite', async () => {
    await assertFails(joinBatch(dbAs(env, 'carol'), 'carol', { token: 'used' }))
  })

  it('denies an expired invite', async () => {
    await assertFails(joinBatch(dbAs(env, 'carol'), 'carol', { token: 'expired' }))
  })

  it('denies a token that does not exist', async () => {
    await assertFails(joinBatch(dbAs(env, 'carol'), 'carol', { token: 'made-up' }))
  })

  it('denies a member burning an invite', async () => {
    await assertFails(joinBatch(dbAs(env, 'alice'), 'alice'))
  })

  it('denies a batch missing any of its three writes', async () => {
    const db = dbAs(env, 'carol')
    await assertFails(joinBatch(db, 'carol', { skip: 'invite' }))
    await assertFails(joinBatch(db, 'carol', { skip: 'group' }))
    await assertFails(joinBatch(db, 'carol', { skip: 'member' }))
  })

  it('denies adding someone other than yourself', async () => {
    const db = dbAs(env, 'carol')
    await assertFails(joinBatch(db, 'carol', { memberIds: ['alice', 'carol', 'dave'] }))
    await assertFails(joinBatch(db, 'carol', { memberIds: ['alice', 'dave'], memberUid: 'dave' }))
  })

  it('denies jumping the turn order or removing members', async () => {
    const db = dbAs(env, 'carol')
    await assertFails(joinBatch(db, 'carol', { memberIds: ['carol', 'alice'] }))
    await assertFails(joinBatch(db, 'carol', { memberIds: ['carol'] }))
  })

  it('denies changing anything else on the group', async () => {
    const db = dbAs(env, 'carol')
    await assertFails(joinBatch(db, 'carol', { extraGroupFields: { name: 'Mine now' } }))
  })

  it('denies a member doc naming a different invite', async () => {
    const db = dbAs(env, 'carol')
    await assertFails(joinBatch(db, 'carol', { joinedVia: 'fresh2' }))
    await assertFails(joinBatch(db, 'carol', { joinedVia: 'used' }))
  })

  it('denies a member doc with extra fields or a bad profile', async () => {
    const db = dbAs(env, 'carol')
    const batch = writeBatch(db)
    batch.update(doc(db, `groups/${G}/invites/fresh`), {
      usedBy: 'carol',
      usedAt: serverTimestamp(),
    })
    batch.update(doc(db, `groups/${G}`), { memberIds: arrayUnion('carol') })
    batch.set(doc(db, `groups/${G}/members/carol`), {
      displayName: '',
      colour: 'red',
      joinedAt: serverTimestamp(),
      joinedVia: 'fresh',
    })
    await assertFails(batch.commit())
  })
})

describe('profiles', () => {
  const alice = (db: Firestore) => doc(db, `groups/${G}/members/alice`)

  it('lets a member edit their own name and colour', async () => {
    const db = dbAs(env, 'alice')
    await assertSucceeds(updateDoc(alice(db), { displayName: 'Ali', colour: '#117a65' }))
  })

  it("denies editing someone else's profile", async () => {
    await assertSucceeds(joinBatch(dbAs(env, 'carol'), 'carol'))
    await assertFails(updateDoc(alice(dbAs(env, 'carol')), { displayName: 'Hacked' }))
  })

  it('denies invalid names and colours', async () => {
    const db = dbAs(env, 'alice')
    await assertFails(updateDoc(alice(db), { displayName: '   ' }))
    await assertFails(updateDoc(alice(db), { displayName: 'x'.repeat(41) }))
    await assertFails(updateDoc(alice(db), { colour: 'red' }))
    await assertFails(updateDoc(alice(db), { colour: '#C0392B' }))
  })

  it('denies changing other fields', async () => {
    const db = dbAs(env, 'alice')
    await assertFails(updateDoc(alice(db), { joinedAt: serverTimestamp() }))
  })

  it('denies deleting a profile', async () => {
    await assertFails(deleteDoc(alice(dbAs(env, 'alice'))))
  })
})
