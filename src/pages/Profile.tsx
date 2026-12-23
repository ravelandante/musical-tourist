import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  cleanDisplayName,
  defaultColour,
  INVITE_LIFETIME_DAYS,
  MAX_NAME_LENGTH,
  memberMrz,
} from '@/domain'
import { signOut } from '@/firebase/auth'
import { createInvite, inviteUrl, updateProfile } from '@/firebase/membership'
import { isAdmin } from '@/firebase/model'
import { useMember } from '@/session/MemberContext'
import { useMembers, type MemberWithId } from '@/session/useMembers'
import { ColourPicker } from './ColourPicker'
import { FieldLabel } from './FieldLabel'
import { initialOf } from './format'
import { MachineStrip } from './MachineStrip'
import type { Members } from './RoundSongs'
import { usePageTitle } from './usePageTitle'

/** Your passport ID card, edited in place, then a list of settings rows. */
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
        <IdCard
          uid={user.uid}
          me={members.get(user.uid)}
          fallbackName={user.displayName}
          email={user.email}
          groupName={group.name}
          timezone={group.timezone}
        />
      )}
      <ul className="settings" aria-label="Settings">
        <li>
          <Invites uid={user.uid} />
        </li>
        <li className="settings-row">
          <div>
            <h2>Turn order</h2>
            <TurnOrder memberIds={group.memberIds} members={members} />
          </div>
        </li>
        {isAdmin(group, user.uid) && (
          <li className="settings-row">
            <div>
              <h2>Admin</h2>
              <p className="note">The next spinner, the deadline, reveals, or voiding the spin.</p>
            </div>
            <Link to="/admin">Correct the current round</Link>
          </li>
        )}
        <li className="settings-row">
          <div>
            <h2>Sign out</h2>
            <p className="note">Signed in as {user.email}</p>
          </div>
          <button onClick={() => signOut()}>Sign out</button>
        </li>
      </ul>
    </main>
  )
}

function IdCard({
  uid,
  me,
  fallbackName,
  email,
  groupName,
  timezone,
}: {
  uid: string
  me: MemberWithId | undefined
  fallbackName: string | null
  email: string | null
  groupName: string
  timezone: string
}) {
  const savedName = me?.displayName ?? fallbackName ?? ''
  const savedColour = me?.colour ?? defaultColour(uid)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(savedName)
  const [colour, setColour] = useState(savedColour)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const editButton = useRef<HTMLButtonElement>(null)
  const cleanName = cleanDisplayName(name)
  const since = me?.joinedAt
    ? new Intl.DateTimeFormat(undefined, {
        month: 'long',
        year: 'numeric',
        timeZone: timezone,
      }).format(me.joinedAt.toDate())
    : '–'

  function open() {
    setName(savedName)
    setColour(savedColour)
    setStatus('idle')
    setEditing(true)
  }

  function close() {
    setEditing(false)
    // Wait for the Edit button to come back before handing it focus.
    requestAnimationFrame(() => editButton.current?.focus())
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!cleanName) return
    setStatus('saving')
    try {
      await updateProfile(uid, { displayName: cleanName, colour })
      setStatus('saved')
      close()
    } catch {
      setStatus('error')
    }
  }

  const shownName = editing ? name : savedName
  const shownColour = editing ? colour : savedColour

  return (
    <section className="id-card" aria-labelledby="id-card-name">
      <p className="ticket-label">Passport · member</p>
      <div className="id-card-main">
        <span className="avatar id-card-avatar" style={{ background: shownColour }} aria-hidden>
          {initialOf(shownName)}
        </span>
        {editing ? (
          <form onSubmit={save} className="id-card-form">
            <h2 id="id-card-name" className="visually-hidden">
              Edit your details
            </h2>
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
                autoFocus
              />
            </label>
            <ColourPicker
              value={colour}
              onChange={(c) => {
                setColour(c)
                setStatus('idle')
              }}
            />
            <div className="id-card-actions">
              <button type="submit" disabled={!cleanName || status === 'saving'}>
                Save
              </button>
              <button type="button" onClick={close} disabled={status === 'saving'}>
                Cancel
              </button>
            </div>
            {status === 'error' && <p role="alert">Couldn't save. Please try again.</p>}
          </form>
        ) : (
          <div className="id-card-details">
            <p className="ticket-label" aria-hidden="true">
              <FieldLabel n={1}>Name</FieldLabel>
            </p>
            <h2 id="id-card-name">{savedName || '…'}</h2>
            <dl>
              <dt className="ticket-label">
                <FieldLabel n={2}>Member since</FieldLabel>
              </dt>
              <dd>{since}</dd>
              {email && (
                <>
                  <dt className="ticket-label">
                    <FieldLabel n={3}>Email</FieldLabel>
                  </dt>
                  <dd>{email}</dd>
                </>
              )}
            </dl>
            <button ref={editButton} type="button" onClick={open}>
              Edit
            </button>
          </div>
        )}
      </div>
      <MachineStrip
        lines={memberMrz({
          groupName,
          name: shownName,
          colour: shownColour,
          joinedAt: me?.joinedAt?.toDate() ?? null,
          tz: timezone,
        })}
      />
      <p role="status" className="visually-hidden">
        {status === 'saved' ? 'Saved.' : ''}
      </p>
    </section>
  )
}

function TurnOrder({ memberIds, members }: { memberIds: string[]; members: Members }) {
  return (
    <ol className="turn-order" aria-label="Turn order">
      {memberIds.map((uid) => {
        const m = members?.get(uid)
        return (
          <li key={uid}>
            <span className="dot" style={m ? { background: m.colour } : undefined} />
            {m?.displayName ?? '…'}
          </li>
        )
      })}
    </ol>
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
    <details className="settings-row settings-fold">
      <summary>
        <h2>Invite someone</h2>
        <span className="note">A one-time link</span>
      </summary>
      <div className="settings-fold-body">
        <p>
          Each link works once and expires after {INVITE_LIFETIME_DAYS} days. New members join at
          the end of the turn order.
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
      </div>
    </details>
  )
}
