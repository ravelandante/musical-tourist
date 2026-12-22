import { useEffect, useId, useState, type FormEvent } from 'react'
import {
  EMPTY_SONG_FORM,
  isShortLink,
  parseSongForm,
  songToForm,
  type Song,
  type SongForm,
} from '@/domain'
import type { Round, Submission } from '@/firebase/model'
import { saveSubmission, SubmitError } from '@/firebase/submit'
import { useMySubmission } from '@/session/useMySubmission'
import { Embed } from './Embed'

type Errors = Partial<Record<keyof Song, string>>

const FIELDS: { name: keyof SongForm; label: string; hint?: string; multiline?: boolean }[] = [
  { name: 'link', label: 'Link', hint: 'Spotify, YouTube, Bandcamp, Apple Music or SoundCloud' },
  { name: 'title', label: 'Title' },
  { name: 'artist', label: 'Artist' },
  { name: 'notes', label: 'Notes / talking points (optional)', multiline: true },
  { name: 'tags', label: 'Genre tags (optional)', hint: 'Separate with commas' },
  { name: 'year', label: 'Release year (optional)' },
  { name: 'foundHow', label: 'How I found it (optional)' },
]

/** The member's own song for the current round: the submit form, or what they submitted. */
export function SubmitPanel({
  uid,
  roundId,
  round,
}: {
  uid: string
  roundId: string
  round: Round
}) {
  const submission = useMySubmission(roundId, uid)
  const [editing, setEditing] = useState(false)

  if (submission === undefined) return null

  const status = round.submissionStatus[uid]
  if (submission && !editing) {
    return (
      <section aria-labelledby="my-song-heading">
        <h3 id="my-song-heading">Your song</h3>
        <p>
          <strong>{submission.title}</strong> by {submission.artist}
        </p>
        <Embed link={submission.link} label={`${submission.title} by ${submission.artist}`} />
        <p role="status">
          Submitted {status?.late ? <strong>late</strong> : 'on time'}
          {submission.flippedAt && ' · flipped'}
        </p>
        {!submission.flippedAt && <button onClick={() => setEditing(true)}>Edit</button>}
      </section>
    )
  }

  return (
    <SongFormView
      uid={uid}
      roundId={roundId}
      round={round}
      existing={submission}
      onDone={() => setEditing(false)}
    />
  )
}

function SongFormView({
  uid,
  roundId,
  round,
  existing,
  onDone,
}: {
  uid: string
  roundId: string
  round: Round
  existing: Submission | null
  onDone: () => void
}) {
  const [form, setForm] = useState<SongForm>(() =>
    existing ? songToForm(existing) : EMPTY_SONG_FORM,
  )
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')

  const id = useId()
  const deadlineMs = round.deadline.toMillis()
  const [now, setNow] = useState(() => Date.now())

  // Re-render when the deadline passes, so the late warning appears on time.
  useEffect(() => {
    const ms = deadlineMs - Date.now()
    if (ms <= 0) return
    const timer = setTimeout(() => setNow(Date.now()), ms + 1000)
    return () => clearTimeout(timer)
  }, [deadlineMs])

  const pastDeadline = now > deadlineMs
  const alreadyLate = round.submissionStatus[uid]?.late ?? false

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseSongForm(form, new Date())
    if (!parsed.ok) {
      setErrors(parsed.errors)
      return
    }
    setErrors({})
    setSaving(true)
    setFailure('')
    try {
      await saveSubmission(uid, roundId, parsed.song)
      onDone()
    } catch (err) {
      setFailure(err instanceof SubmitError ? err.message : 'Saving failed. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="song-form" onSubmit={onSubmit} noValidate aria-labelledby="song-form-heading">
      <h3 id="song-form-heading">{existing ? 'Edit your song' : 'Submit your song'}</h3>
      {pastDeadline && !existing && (
        <p className="note">The deadline has passed, so this will count as late.</p>
      )}
      {pastDeadline && existing && !alreadyLate && (
        <p className="note">
          The deadline has passed: changing the link, title or artist will make it late.
        </p>
      )}
      {FIELDS.map(({ name, label, hint: baseHint, multiline }) => {
        const hint =
          name === 'link' && isShortLink(form.link)
            ? "Short share links can't show a player: paste the full link instead"
            : baseHint
        const error = errors[name]
        const fieldId = `${id}-${name}`
        const describedBy = [hint && `${fieldId}-hint`, error && `${fieldId}-error`]
          .filter(Boolean)
          .join(' ')
        const props = {
          id: fieldId,
          name,
          value: form[name],
          'aria-invalid': error ? true : undefined,
          'aria-describedby': describedBy || undefined,
          onChange: (e: { target: { value: string } }) =>
            setForm((f) => ({ ...f, [name]: e.target.value })),
        }
        return (
          <div key={name} className="field">
            <label htmlFor={fieldId}>{label}</label>
            {hint && (
              <span id={`${fieldId}-hint`} className="note">
                {hint}
              </span>
            )}
            {multiline ? (
              <textarea rows={3} {...props} />
            ) : (
              <input
                {...props}
                type={name === 'link' ? 'url' : 'text'}
                inputMode={name === 'year' ? 'numeric' : undefined}
              />
            )}
            {error && (
              <span id={`${fieldId}-error`} className="error">
                {error}
              </span>
            )}
          </div>
        )
      })}
      <div>
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : existing ? 'Save changes' : 'Submit'}
        </button>{' '}
        {existing && (
          <button type="button" onClick={onDone} disabled={saving}>
            Cancel
          </button>
        )}
      </div>
      {failure && <p role="alert">{failure}</p>}
    </form>
  )
}
