import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  EMPTY_SONG_FORM,
  embedFor,
  isShortLink,
  normaliseLink,
  parseSongForm,
  songToForm,
  type Song,
  type SongForm,
  type SongInfo,
} from '@/domain'
import type { Round, Submission } from '@/firebase/model'
import { saveSubmission, SubmitError } from '@/firebase/submit'
import { useMySubmission } from '@/session/useMySubmission'
import { useSongInfo } from '@/session/useSongInfo'
import { Embed } from './Embed'

type Errors = Partial<Record<keyof Song, string>>

interface FieldSpec {
  name: keyof SongForm
  label: string
  hint?: string
  multiline?: boolean
}

const LINK: FieldSpec = {
  name: 'link',
  label: 'Link',
  hint: 'Spotify, YouTube, Bandcamp, Apple Music or SoundCloud',
}
const MAIN_FIELDS: FieldSpec[] = [
  { name: 'title', label: 'Title' },
  { name: 'artist', label: 'Artist' },
  { name: 'notes', label: 'Notes / talking points (optional)', multiline: true },
]
/** Tucked under "Add details (optional)". */
const DETAIL_FIELDS: FieldSpec[] = [
  { name: 'tags', label: 'Genre tags (optional)', hint: 'Separate with commas' },
  { name: 'year', label: 'Release year (optional)' },
  { name: 'foundHow', label: 'How I found it (optional)' },
]

/** How long the link has to sit still before its player is previewed. */
const PREVIEW_DELAY_MS = 400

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
    const late = status?.late ?? false
    return (
      <section className="luggage-tag" aria-labelledby="my-song-heading">
        <div className="luggage-tag-head">
          <h3 id="my-song-heading" className="ticket-label">
            Your song · checked in
          </h3>
          <p role="status" className="luggage-tag-status" data-late={late || undefined}>
            Submitted {late ? 'late' : 'on time'}
            {submission.flippedAt && ' · flipped'}
          </p>
        </div>
        <p className="luggage-tag-title">{submission.title}</p>
        <p className="luggage-tag-artist">{submission.artist}</p>
        <Embed link={submission.link} label={`${submission.title} by ${submission.artist}`} />
        {!submission.flippedAt && (
          <div>
            <button onClick={() => setEditing(true)}>Edit</button>
          </div>
        )}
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
  const [detailsOpen, setDetailsOpen] = useState(
    () => !!existing && (existing.tags.length > 0 || existing.year !== null || !!existing.foundHow),
  )
  const preview = usePreviewLink(form.link)

  /** What the last lookup filled in, to tell it apart from what the member typed. */
  const autofilled = useRef<SongInfo>({ title: '', artist: '' })
  const link = normaliseLink(form.link)
  const { looking, info } = useSongInfo(link === (existing?.link ?? '') ? null : link, (found) => {
    // Fields still holding the last link's autofill follow the new link, even if that empties
    // them; anything typed stays.
    const last = autofilled.current
    const next = found ?? { title: '', artist: '' }
    const title = form.title === last.title ? next.title : form.title
    const artist = form.artist === last.artist ? next.artist : form.artist
    autofilled.current = next
    setForm((f) => ({ ...f, title, artist }))
  })
  // When editing, the old title and artist are the member's own, so a new link only offers its.
  const offer = existing &&
    info && {
      title: info.title || form.title,
      artist: info.artist || form.artist,
    }
  const showOffer = offer && (offer.title !== form.title || offer.artist !== form.artist)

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
      if (DETAIL_FIELDS.some(({ name }) => parsed.errors[name])) setDetailsOpen(true)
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

  function renderField({ name, label, hint: baseHint, multiline }: FieldSpec) {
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
      {renderField(LINK)}
      {preview && (
        <div className="song-form-preview">
          <Embed link={preview} label="Your song" />
        </div>
      )}
      <p role="status" className="note song-form-lookup">
        {looking && 'Looking up the song…'}
      </p>
      {showOffer && (
        <div>
          <button type="button" onClick={() => setForm((f) => ({ ...f, ...offer }))}>
            Use{' '}
            {[info.title && `“${info.title}”`, info.artist && `by ${info.artist}`]
              .filter(Boolean)
              .join(' ')}
          </button>
        </div>
      )}
      {MAIN_FIELDS.map(renderField)}
      <details
        className="song-form-details"
        open={detailsOpen}
        onToggle={(e) => setDetailsOpen(e.currentTarget.open)}
      >
        <summary>Add details (optional)</summary>
        <div className="song-form-details-body">{DETAIL_FIELDS.map(renderField)}</div>
      </details>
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

/**
 * The link to preview a player for: the typed link once it has settled and can be embedded, so a
 * half-typed link doesn't load a stream of players.
 */
function usePreviewLink(text: string): string | null {
  const link = normaliseLink(text)
  const playable = embedFor(link) ? link : null
  const [settled, setSettled] = useState(playable)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(playable), PREVIEW_DELAY_MS)
    return () => clearTimeout(timer)
  }, [playable])
  return playable && settled === playable ? playable : null
}
