import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { isShortLink, linkProblem, normaliseLink } from '@/domain'
import { fixLink, SubmitError } from '@/firebase/submit'
import { Embed } from './Embed'
import { usePreviewLink } from './usePreviewLink'

/** On your own flipped postcard: replace a broken or wrong link, the one thing still editable. */
export function FixLink({ uid, roundId, link }: { uid: string; roundId: string; link: string }) {
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)

  // Closing the form hands focus back to the button that opened it.
  useEffect(() => {
    if (wasOpen.current && !open) button.current?.focus()
    wasOpen.current = open
  }, [open])

  function close(didSave: boolean) {
    setSaved(didSave)
    setOpen(false)
  }

  return (
    <div className="fix-link">
      {open ? (
        <FixLinkForm uid={uid} roundId={roundId} link={link} onDone={close} />
      ) : (
        <button ref={button} className="link" onClick={() => setOpen(true)}>
          Fix the link
        </button>
      )}
      <p role="status" className="visually-hidden">
        {saved && !open && 'Link saved.'}
      </p>
    </div>
  )
}

function FixLinkForm({
  uid,
  roundId,
  link: current,
  onDone,
}: {
  uid: string
  roundId: string
  link: string
  onDone: (saved: boolean) => void
}) {
  const [text, setText] = useState(current)
  const [error, setError] = useState<string | null>(null)
  const [failure, setFailure] = useState('')
  const [saving, setSaving] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const link = normaliseLink(text)
  const preview = usePreviewLink(text)

  // Selected, so a paste replaces the old link.
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const problem = linkProblem(link)
    setError(problem)
    setFailure('')
    if (problem) {
      input.current?.focus()
      return
    }
    if (link === current) {
      onDone(false)
      return
    }
    setSaving(true)
    try {
      await fixLink(uid, roundId, link)
      onDone(true)
    } catch (err) {
      setFailure(err instanceof SubmitError ? err.message : 'Saving failed. Try again.')
      setSaving(false)
    }
  }

  return (
    <form className="song-form" onSubmit={onSubmit} noValidate aria-label="Fix the link">
      <div className="field">
        <label htmlFor={id}>New link</label>
        <span id={`${id}-hint`} className="note">
          {isShortLink(text)
            ? "Short share links can't show a player: paste the full link instead"
            : 'Only the link changes, and the song is marked as edited'}
        </span>
        <input
          ref={input}
          id={id}
          type="url"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
        />
        {error && (
          <span id={`${id}-error`} className="error">
            {error}
          </span>
        )}
      </div>
      {preview && preview !== current && (
        <div className="song-form-preview">
          <Embed link={preview} label="The new link" />
        </div>
      )}
      <div>
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save link'}
        </button>{' '}
        <button type="button" onClick={() => onDone(false)} disabled={saving}>
          Cancel
        </button>
      </div>
      {failure && <p role="alert">{failure}</p>}
    </form>
  )
}
