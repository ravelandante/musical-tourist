import { useRef, useState } from 'react'
import { moveItem } from '@/domain'
import { setTurnOrder, SettingsError } from '@/firebase/settings'
import { MoveButtons } from './MoveButtons'
import type { Members } from './RoundSongs'

/** The Turn order settings row: who spins after whom, which any member can rearrange in place. */
export function TurnOrder({
  uid,
  memberIds,
  nextSpinnerId,
  members,
}: {
  uid: string
  memberIds: string[]
  nextSpinnerId: string
  members: Members
}) {
  const [draft, setDraft] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const editButton = useRef<HTMLButtonElement>(null)
  const name = (u: string) => members?.get(u)?.displayName ?? '…'

  function open() {
    setDraft(memberIds)
    setError(null)
    setAnnouncement('')
  }

  function close() {
    setDraft(null)
    // Wait for the Edit button to come back before handing it focus.
    requestAnimationFrame(() => editButton.current?.focus())
  }

  function move(order: string[], index: number, by: -1 | 1) {
    setDraft(moveItem(order, index, by))
    setAnnouncement(`${name(order[index])}: ${index + by + 1} of ${order.length}`)
  }

  async function save(order: string[]) {
    setBusy(true)
    setError(null)
    try {
      await setTurnOrder(uid, order)
      setAnnouncement('Turn order saved.')
      close()
    } catch (err) {
      setError(err instanceof SettingsError ? err.message : "Couldn't save. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  const member = (u: string) => (
    <>
      <span className="dot" style={{ background: members?.get(u)?.colour }} />
      {name(u)}
    </>
  )

  return (
    <div className="settings-row">
      <div>
        <h2>Turn order</h2>
        {!draft && (
          <ol className="turn-order" aria-label="Turn order">
            {memberIds.map((u) => (
              <li key={u}>{member(u)}</li>
            ))}
          </ol>
        )}
      </div>
      {!draft && memberIds.length > 1 && (
        <button ref={editButton} type="button" onClick={open} aria-label="Edit the turn order">
          Edit
        </button>
      )}
      {draft && (
        <div className="settings-editor" role="group" aria-label="Edit the turn order">
          <p className="note">
            {name(nextSpinnerId)} still spins next. The new order carries on from there.
          </p>
          <ol className="reorder">
            {draft.map((u, i) => (
              <li key={u}>
                <span>{member(u)}</span>
                <MoveButtons
                  label={name(u)}
                  index={i}
                  count={draft.length}
                  disabled={busy}
                  onMove={(by) => move(draft, i, by)}
                />
              </li>
            ))}
          </ol>
          <div className="settings-actions">
            <button type="button" className="primary" onClick={() => save(draft)} disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </button>
            <button type="button" onClick={close} disabled={busy}>
              Cancel
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
      )}
      <p role="status" className="visually-hidden">
        {announcement}
      </p>
    </div>
  )
}
