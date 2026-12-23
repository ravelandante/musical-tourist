export type SubmissionStatus = 'on-time' | 'late' | 'missed' | 'pending'

/**
 * - on time: submitted at or before the deadline
 * - late: after the deadline, before the next spin
 * - missed: nothing by the next spin
 * - pending: nothing yet, and the next spin hasn't happened
 *
 * `nextSpinAt` is null while the round is still current.
 */
export function submissionStatus(
  submittedAt: Date | null,
  deadline: Date,
  nextSpinAt: Date | null,
): SubmissionStatus {
  if (submittedAt && (!nextSpinAt || submittedAt.getTime() < nextSpinAt.getTime())) {
    return submittedAt.getTime() <= deadline.getTime() ? 'on-time' : 'late'
  }
  return nextSpinAt ? 'missed' : 'pending'
}

/** A submitted song, as stored in `rounds/{r}/submissions/{uid}` (minus the markers). */
export interface Song {
  link: string
  title: string
  artist: string
  notes: string
  tags: string[]
  year: number | null
  foundHow: string
}

/** The submit form's raw text. Tags are comma-separated. */
export type SongForm = Record<keyof Song, string>

/** Keep in sync with validSong() in firestore.rules. */
export const SONG_LIMITS = {
  link: 500,
  title: 200,
  artist: 200,
  notes: 2000,
  tags: 10,
  tag: 40,
  foundHow: 500,
  minYear: 1000,
} as const

export type ParsedSong =
  { ok: true; song: Song } | { ok: false; errors: Partial<Record<keyof Song, string>> }

export const EMPTY_SONG_FORM: SongForm = {
  link: '',
  title: '',
  artist: '',
  notes: '',
  tags: '',
  year: '',
  foundHow: '',
}

export function songToForm(song: Song): SongForm {
  return {
    ...song,
    tags: song.tags.join(', '),
    year: song.year === null ? '' : String(song.year),
  }
}

/** A typed link as it will be saved: trimmed, with https:// added if there's no scheme. */
export function normaliseLink(text: string): string {
  const link = text.trim()
  return link && !/^[a-z][a-z0-9+.-]*:/i.test(link) ? `https://${link}` : link
}

const tooLong = (max: number) => `Keep it under ${max} characters`

/** What's wrong with a normalised link, or null if it can be saved. */
export function linkProblem(link: string): string | null {
  if (!link) return 'Paste a link to the song'
  if (!/^https:\/\/\S+$/.test(link)) return 'Use an https:// link'
  return link.length > SONG_LIMITS.link ? tooLong(SONG_LIMITS.link) : null
}

/** Cleans up the form and checks it against the same limits as the rules. */
export function parseSongForm(form: SongForm, now: Date): ParsedSong {
  const errors: Partial<Record<keyof Song, string>> = {}
  const link = normaliseLink(form.link)
  const badLink = linkProblem(link)
  if (badLink) errors.link = badLink

  const title = form.title.trim()
  if (!title) errors.title = 'Add the title'
  else if (title.length > SONG_LIMITS.title) errors.title = tooLong(SONG_LIMITS.title)

  const artist = form.artist.trim()
  if (!artist) errors.artist = 'Add the artist'
  else if (artist.length > SONG_LIMITS.artist) errors.artist = tooLong(SONG_LIMITS.artist)

  const notes = form.notes.trim()
  if (notes.length > SONG_LIMITS.notes) errors.notes = tooLong(SONG_LIMITS.notes)

  const seen = new Set<string>()
  const tags: string[] = []
  for (const raw of form.tags.split(',')) {
    const tag = raw.trim()
    if (tag && !seen.has(tag.toLowerCase())) {
      seen.add(tag.toLowerCase())
      tags.push(tag)
    }
  }
  if (tags.length > SONG_LIMITS.tags) errors.tags = `Up to ${SONG_LIMITS.tags} tags`
  else if (tags.some((t) => t.length > SONG_LIMITS.tag))
    errors.tags = `Keep each tag under ${SONG_LIMITS.tag} characters`

  // The rules compare against the server's year in UTC.
  const maxYear = now.getUTCFullYear() + 1
  const yearText = form.year.trim()
  const year = yearText ? Number(yearText) : null
  if (year !== null && (!/^\d{4}$/.test(yearText) || year < SONG_LIMITS.minYear || year > maxYear))
    errors.year = `A year from ${SONG_LIMITS.minYear} to ${maxYear}`

  const foundHow = form.foundHow.trim()
  if (foundHow.length > SONG_LIMITS.foundHow) errors.foundHow = tooLong(SONG_LIMITS.foundHow)

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, song: { link, title, artist, notes, tags, year, foundHow } }
}

/** Whether an edit changes the song itself, which after the deadline makes it late. */
export function songChanged(before: Song, after: Song): boolean {
  return (
    before.link !== after.link || before.title !== after.title || before.artist !== after.artist
  )
}

export interface MemberSubmission {
  uid: string
  state: Exclude<SubmissionStatus, 'missed'>
}

/**
 * Each member's state in the current round, in turn order. Anyone with a status entry who is no
 * longer a member still shows, after the rest.
 */
export function submissionSummary(
  memberIds: string[],
  statusByUid: Record<string, { late: boolean }>,
): MemberSubmission[] {
  const uids = [...memberIds, ...Object.keys(statusByUid).filter((u) => !memberIds.includes(u))]
  return uids.map((uid) => {
    const status = statusByUid[uid]
    return { uid, state: !status ? 'pending' : status.late ? 'late' : 'on-time' }
  })
}

export interface MemberOutcome {
  uid: string
  state: Exclude<SubmissionStatus, 'pending'>
}

/**
 * How each member did in a closed round (one the next spin has moved on from), in turn order:
 * on time, late, or missed if they had nothing in. The late flag is the server's, and the rules
 * take no submissions after the next spin, so the stored status is final.
 *
 * Only members who had joined by the spin can miss it: someone who joined halfway through is
 * left out unless they submitted. A member whose join time isn't known counts as joined.
 */
export function roundOutcome(
  memberIds: string[],
  statusByUid: Record<string, { late: boolean }>,
  spunAt: Date,
  joinedAt: (uid: string) => Date | null | undefined,
): MemberOutcome[] {
  return submissionSummary(memberIds, statusByUid).flatMap(({ uid, state }): MemberOutcome[] => {
    if (state !== 'pending') return [{ uid, state }]
    const joined = joinedAt(uid)
    return joined && joined.getTime() > spunAt.getTime() ? [] : [{ uid, state: 'missed' as const }]
  })
}
