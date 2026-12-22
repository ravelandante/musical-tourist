import { describe, expect, it } from 'vitest'
import {
  EMPTY_SONG_FORM,
  normaliseLink,
  parseSongForm,
  roundOutcome,
  songChanged,
  songToForm,
  submissionStatus,
  submissionSummary,
  type Song,
  type SongForm,
} from '@/domain/submission'

const deadline = new Date('2027-01-10T16:00+02:00')
const nextSpin = new Date('2027-01-17T18:00+02:00')
const at = (iso: string) => new Date(`${iso}+02:00`)

describe('submissionStatus', () => {
  it('is on time before the deadline', () => {
    expect(submissionStatus(at('2027-01-08T12:00'), deadline, null)).toBe('on-time')
  })

  it('is on time at exactly the deadline', () => {
    expect(submissionStatus(deadline, deadline, null)).toBe('on-time')
  })

  it('is late after the deadline', () => {
    expect(submissionStatus(at('2027-01-10T16:01'), deadline, null)).toBe('late')
    expect(submissionStatus(at('2027-01-15T09:00'), deadline, nextSpin)).toBe('late')
  })

  it('is pending with nothing submitted while the round is current', () => {
    expect(submissionStatus(null, deadline, null)).toBe('pending')
  })

  it('is missed with nothing submitted by the next spin', () => {
    expect(submissionStatus(null, deadline, nextSpin)).toBe('missed')
  })

  it('is missed if submitted at or after the next spin', () => {
    expect(submissionStatus(nextSpin, deadline, nextSpin)).toBe('missed')
  })

  it('keeps an on-time submission on time after the next spin', () => {
    expect(submissionStatus(at('2027-01-08T12:00'), deadline, nextSpin)).toBe('on-time')
  })
})

const NOW = new Date('2027-01-05T12:00:00Z')
const FORM: SongForm = {
  ...EMPTY_SONG_FORM,
  link: 'https://open.spotify.com/track/abc',
  title: 'Pata Pata',
  artist: 'Miriam Makeba',
}
const parse = (form: Partial<SongForm>) => parseSongForm({ ...FORM, ...form }, NOW)
const errorsOf = (form: Partial<SongForm>) => {
  const result = parse(form)
  return result.ok ? {} : result.errors
}

describe('normaliseLink', () => {
  it('trims and adds https:// when there is no scheme', () => {
    expect(normaliseLink('  youtu.be/abc ')).toBe('https://youtu.be/abc')
  })

  it('keeps a link that has a scheme, and an empty one', () => {
    expect(normaliseLink('http://example.com')).toBe('http://example.com')
    expect(normaliseLink('   ')).toBe('')
  })
})

describe('parseSongForm', () => {
  it('accepts the required fields alone', () => {
    expect(parse({})).toEqual({
      ok: true,
      song: {
        link: 'https://open.spotify.com/track/abc',
        title: 'Pata Pata',
        artist: 'Miriam Makeba',
        notes: '',
        tags: [],
        year: null,
        foundHow: '',
      },
    })
  })

  it('trims every field', () => {
    const result = parse({ title: '  Pata Pata ', notes: ' hi \n', foundHow: ' radio ' })
    expect(result.ok && result.song).toMatchObject({
      title: 'Pata Pata',
      notes: 'hi',
      foundHow: 'radio',
    })
  })

  it('requires a link, title and artist', () => {
    expect(Object.keys(errorsOf({ link: ' ', title: '', artist: '  ' }))).toEqual([
      'link',
      'title',
      'artist',
    ])
  })

  it('adds https:// to a bare link', () => {
    const result = parse({ link: 'youtu.be/xyz' })
    expect(result.ok && result.song.link).toBe('https://youtu.be/xyz')
  })

  it('refuses http and other schemes', () => {
    expect(errorsOf({ link: 'http://example.com' }).link).toMatch(/https/)
    expect(errorsOf({ link: 'spotify:track:abc' }).link).toMatch(/https/)
    expect(errorsOf({ link: 'https://example.com/a song' }).link).toMatch(/https/)
  })

  it('splits tags on commas, dropping blanks and repeats', () => {
    const result = parse({ tags: 'Jazz, mbaqanga,, jazz , ' })
    expect(result.ok && result.song.tags).toEqual(['Jazz', 'mbaqanga'])
  })

  it('limits the number and length of tags', () => {
    expect(errorsOf({ tags: 'a,b,c,d,e,f,g,h,i,j,k' }).tags).toMatch(/Up to 10/)
    expect(errorsOf({ tags: 'x'.repeat(41) }).tags).toMatch(/40/)
  })

  it('parses the year, up to next year', () => {
    expect(parse({ year: ' 1967 ' })).toMatchObject({ ok: true, song: { year: 1967 } })
    expect(parse({ year: '2028' }).ok).toBe(true)
    expect(errorsOf({ year: '2029' }).year).toBeDefined()
    expect(errorsOf({ year: '999' }).year).toBeDefined()
    expect(errorsOf({ year: '19.5' }).year).toBeDefined()
    expect(errorsOf({ year: 'sixties' }).year).toBeDefined()
  })

  it('limits the lengths of the text fields', () => {
    expect(
      Object.keys(
        errorsOf({
          title: 'a'.repeat(201),
          artist: 'a'.repeat(201),
          notes: 'a'.repeat(2001),
          foundHow: 'a'.repeat(501),
          link: `https://x.com/${'a'.repeat(500)}`,
        }),
      ).sort(),
    ).toEqual(['artist', 'foundHow', 'link', 'notes', 'title'])
  })

  it('round-trips a song through the form', () => {
    const song = { ...(parse({ tags: 'a, b', year: '1967', notes: 'hi' }) as { song: Song }).song }
    expect(parseSongForm(songToForm(song), NOW)).toEqual({ ok: true, song })
  })
})

describe('songChanged', () => {
  const song = (parse({}) as { song: Song }).song

  it('is true when the link, title or artist changes', () => {
    expect(songChanged(song, { ...song, link: 'https://youtu.be/x' })).toBe(true)
    expect(songChanged(song, { ...song, title: 'Other' })).toBe(true)
    expect(songChanged(song, { ...song, artist: 'Other' })).toBe(true)
  })

  it('is false for notes, tags, year and how it was found', () => {
    expect(songChanged(song, { ...song, notes: 'x', tags: ['y'], year: 2000, foundHow: 'z' })).toBe(
      false,
    )
  })
})

describe('submissionSummary', () => {
  it('lists every member in turn order with their state', () => {
    expect(
      submissionSummary(['alice', 'bob', 'cara'], { cara: { late: true }, alice: { late: false } }),
    ).toEqual([
      { uid: 'alice', state: 'on-time' },
      { uid: 'bob', state: 'pending' },
      { uid: 'cara', state: 'late' },
    ])
  })

  it('keeps a submitter who is no longer a member, at the end', () => {
    expect(submissionSummary(['alice'], { dan: { late: false } })).toEqual([
      { uid: 'alice', state: 'pending' },
      { uid: 'dan', state: 'on-time' },
    ])
  })
})

describe('roundOutcome', () => {
  const spunAt = at('2027-01-03T18:00')
  const before = at('2026-12-20T12:00')
  const joinedAt = (dates: Record<string, Date | null>) => (uid: string) => dates[uid]

  it('marks members with nothing in as missed', () => {
    expect(
      roundOutcome(
        ['alice', 'bob', 'cara'],
        { alice: { late: false }, cara: { late: true } },
        spunAt,
        joinedAt({ alice: before, bob: before, cara: before }),
      ),
    ).toEqual([
      { uid: 'alice', state: 'on-time' },
      { uid: 'bob', state: 'missed' },
      { uid: 'cara', state: 'late' },
    ])
  })

  it('leaves out someone who joined after the spin and sent nothing', () => {
    expect(
      roundOutcome(
        ['alice', 'bob'],
        {},
        spunAt,
        joinedAt({ alice: before, bob: at('2027-01-05T09:00') }),
      ),
    ).toEqual([{ uid: 'alice', state: 'missed' }])
  })

  it('keeps someone who joined after the spin and still submitted', () => {
    expect(
      roundOutcome(
        ['bob'],
        { bob: { late: false } },
        spunAt,
        joinedAt({ bob: at('2027-01-05T09:00') }),
      ),
    ).toEqual([{ uid: 'bob', state: 'on-time' }])
  })

  it('counts a member with no known join time as joined', () => {
    expect(roundOutcome(['alice'], {}, spunAt, joinedAt({ alice: null }))).toEqual([
      { uid: 'alice', state: 'missed' },
    ])
    expect(roundOutcome(['alice'], {}, spunAt, () => undefined)).toEqual([
      { uid: 'alice', state: 'missed' },
    ])
  })

  it('keeps a submitter who is no longer a member', () => {
    expect(roundOutcome([], { dan: { late: true } }, spunAt, () => undefined)).toEqual([
      { uid: 'dan', state: 'late' },
    ])
  })
})
