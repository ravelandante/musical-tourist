import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { cleanDisplayName, defaultColour, INVITE_LIFETIME_DAYS, MAX_NAME_LENGTH } from '@/domain'
import { signOut } from '@/firebase/auth'
import { createInvite, inviteUrl, updateProfile } from '@/firebase/membership'
import { isAdmin } from '@/firebase/model'
import { useMember } from '@/session/MemberContext'
import { useMembers, type MemberWithId } from '@/session/useMembers'
import { ColourPicker } from './ColourPicker'
import { usePageTitle } from './usePageTitle'

export function Profile() {
  usePageTitle('Profile')
  const { user, group } = useMember()
  const members = useMembers()

  return (
    <main id="main" tabIndex={-1} className="page">
      <h1>Profile</h1>
      {members === null ? (
        <p role="status">Loading…</p>
      ) : (
        <ProfileForm uid={user.uid} me={members.get(user.uid)} fallbackName={user.displayName} />
      )}
      <Invites uid={user.uid} />
      {isAdmin(group, user.uid) && (
        <section aria-labelledby="admin-heading">
          <h2 id="admin-heading">Admin</h2>
          <p>
            <Link to="/admin">Correct the current round</Link>: the next spinner, the deadline,
            reveals, or voiding the spin.
          </p>
        </section>
      )}
      <h2>Account</h2>
      <p>Signed in as {user.email}</p>
      <button onClick={() => signOut()}>Sign out</button>
    </main>
  )
}

function ProfileForm({
  uid,
  me,
  fallbackName,
}: {
  uid: string
  me: MemberWithId | undefined
  fallbackName: string | null
}) {
  const [name, setName] = useState(me?.displayName ?? fallbackName ?? '')
  const [colour, setColour] = useState(me?.colour ?? defaultColour(uid))
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const cleanName = cleanDisplayName(name)

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!cleanName) return
    setStatus('saving')
    try {
      await updateProfile(uid, { displayName: cleanName, colour })
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }

  return (
    <form onSubmit={save}>
      <label>
        Name
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setStatus('idle')
          }}
          maxLength={MAX_NAME_LENGTH}
          required
        />
      </label>
      <ColourPicker
        value={colour}
        onChange={(c) => {
          setColour(c)
          setStatus('idle')
        }}
      />
      <button type="submit" disabled={!cleanName || status === 'saving'}>
        Save
      </button>
      {status === 'saved' && <p role="status">Saved.</p>}
      {status === 'error' && <p role="alert">Couldn't save. Please try again.</p>}
    </form>
  )
}

function Invites({ uid }: { uid: string }) {
  const [link, setLink] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [copied, setCopied] = useState(false)

  async function create() {
    setBusy(true)
    setError(false)
    setCopied(false)
    try {
      setLink(inviteUrl(await createInvite(uid)))
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (!link) return
    await navigator.clipboard.writeText(link)
    setCopied(true)
  }

  return (
    <section>
      <h2>Invite someone</h2>
      <p>
        Each link works once and expires after {INVITE_LIFETIME_DAYS} days. New members join at the
        end of the turn order.
      </p>
      <button onClick={create} disabled={busy}>
        {link ? 'Create another link' : 'Create invite link'}
      </button>
      {error && <p role="alert">Couldn't create an invite. Please try again.</p>}
      {link && (
        <p className="invite-link">
          <input
            readOnly
            value={link}
            aria-label="Invite link"
            onFocus={(e) => e.target.select()}
          />
          <button onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
        </p>
      )}
    </section>
  )
}
