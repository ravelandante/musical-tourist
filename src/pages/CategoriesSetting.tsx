import { useRef, useState, type FormEvent } from 'react'
import { MAX_CATEGORY_LABEL, MAX_RATING_CATEGORIES, moveItem, type RatingCategory } from '@/domain'
import { setRatingCategories, SettingsError } from '@/firebase/settings'
import { MoveButtons } from './MoveButtons'

/** The Rating categories settings row: everyone sees them, and admins can change them in place. */
export function CategoriesSetting({
  uid,
  categories,
  canEdit,
}: {
  uid: string
  categories: RatingCategory[]
  canEdit: boolean
}) {
  const [draft, setDraft] = useState<RatingCategory[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')
  /** The category just added, whose empty field takes focus. */
  const [added, setAdded] = useState<string | null>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const editor = useRef<HTMLFormElement>(null)

  function open() {
    setDraft(categories)
    setAdded(null)
    setError(null)
    setAnnouncement('')
  }

  function close() {
    setDraft(null)
    // Wait for the Edit button to come back before handing it focus.
    requestAnimationFrame(() => editButton.current?.focus())
  }

  function change(next: RatingCategory[], said = '') {
    setDraft(next)
    setError(null)
    setAnnouncement(said)
  }

  function add(list: RatingCategory[]) {
    // A random id, so a new category never picks up an old one's scores.
    const id = crypto.randomUUID()
    change([...list, { id, label: '' }])
    setAdded(id)
  }

  function remove(list: RatingCategory[], index: number, label: string) {
    change(
      list.filter((_, i) => i !== index),
      `${label} removed`,
    )
    // The button that had focus has gone with its row.
    editor.current?.focus()
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!draft) return
    setBusy(true)
    setError(null)
    try {
      await setRatingCategories(uid, draft)
      setAnnouncement('Rating categories saved.')
      close()
    } catch (err) {
      setError(err instanceof SettingsError ? err.message : "Couldn't save. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="settings-row">
      <div>
        <h2>Rating categories</h2>
        {!draft && <p className="note">{categories.map((c) => c.label).join(' · ')}</p>}
      </div>
      {!draft && canEdit && (
        <button
          ref={editButton}
          type="button"
          onClick={open}
          aria-label="Edit the rating categories"
        >
          Edit
        </button>
      )}
      {draft && (
        <form
          ref={editor}
          tabIndex={-1}
          className="settings-editor"
          aria-label="Edit the rating categories"
          onSubmit={save}
        >
          <p className="note">
            Changes start from the next spin. Rounds already spun keep their categories.
          </p>
          <ol className="reorder">
            {draft.map((c, i) => {
              const label = c.label.trim() || `category ${i + 1}`
              return (
                <li key={c.id}>
                  <input
                    aria-label={`Category ${i + 1}`}
                    value={c.label}
                    maxLength={MAX_CATEGORY_LABEL}
                    required
                    disabled={busy}
                    autoFocus={c.id === added}
                    onChange={(e) =>
                      change(draft.map((d, j) => (j === i ? { ...d, label: e.target.value } : d)))
                    }
                  />
                  <MoveButtons
                    label={label}
                    index={i}
                    count={draft.length}
                    disabled={busy}
                    onMove={(by) =>
                      change(moveItem(draft, i, by), `${label}: ${i + by + 1} of ${draft.length}`)
                    }
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${label}`}
                    disabled={busy || draft.length === 1}
                    onClick={() => remove(draft, i, label)}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </li>
              )
            })}
          </ol>
          <div className="settings-actions">
            <button type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </button>
            <button type="button" onClick={close} disabled={busy}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => add(draft)}
              disabled={busy || draft.length >= MAX_RATING_CATEGORIES}
            >
              Add a category
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      <p role="status" className="visually-hidden">
        {announcement}
      </p>
    </div>
  )
}
