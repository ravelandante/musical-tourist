import { describe, expect, it } from 'vitest'
import { embedFor, isShortLink, serviceName } from '@/domain/embed'

const SPOTIFY_ID = '4uLU6hMCjMI75M1A2tKUQC'
const YT_ID = 'dQw4w9WgXcQ'

describe('embedFor', () => {
  it.each([
    [`https://open.spotify.com/track/${SPOTIFY_ID}`, 'track', 152],
    [`https://open.spotify.com/track/${SPOTIFY_ID}?si=abc123`, 'track', 152],
    [`https://open.spotify.com/intl-de/track/${SPOTIFY_ID}`, 'track', 152],
    [`https://open.spotify.com/intl-pt-br/track/${SPOTIFY_ID}/`, 'track', 152],
    [`https://OPEN.Spotify.com/track/${SPOTIFY_ID}`, 'track', 152],
    [`https://open.spotify.com/album/${SPOTIFY_ID}`, 'album', 352],
    [`https://open.spotify.com/playlist/${SPOTIFY_ID}`, 'playlist', 352],
  ])('embeds the Spotify link %s', (link, type, height) => {
    expect(embedFor(link)).toEqual({
      provider: 'spotify',
      src: `https://open.spotify.com/embed/${type}/${SPOTIFY_ID}`,
      size: { height },
    })
  })

  it.each([
    `https://www.youtube.com/watch?v=${YT_ID}`,
    `https://youtube.com/watch?v=${YT_ID}&list=PL123&index=2`,
    `https://m.youtube.com/watch?v=${YT_ID}`,
    `https://music.youtube.com/watch?v=${YT_ID}&si=xyz`,
    `https://youtu.be/${YT_ID}`,
    `https://youtu.be/${YT_ID}?si=xyz`,
    `https://www.youtube.com/shorts/${YT_ID}`,
    `https://www.youtube.com/live/${YT_ID}`,
    `https://www.youtube.com/embed/${YT_ID}`,
  ])('embeds the YouTube link %s', (link) => {
    expect(embedFor(link)).toEqual({
      provider: 'youtube',
      src: `https://www.youtube-nocookie.com/embed/${YT_ID}`,
      size: { aspect: '16 / 9' },
    })
  })

  it.each([
    ['90', 90],
    ['90s', 90],
    ['1m30s', 90],
    ['1h2m3s', 3723],
  ])('keeps the YouTube start time t=%s', (t, seconds) => {
    expect(embedFor(`https://youtu.be/${YT_ID}?t=${t}`)?.src).toBe(
      `https://www.youtube-nocookie.com/embed/${YT_ID}?start=${seconds}`,
    )
  })

  it.each([
    [
      'https://music.apple.com/za/album/pata-pata/1440839718?i=1440839730',
      'https://embed.music.apple.com/za/album/pata-pata/1440839718?i=1440839730',
      175,
    ],
    [
      'https://music.apple.com/us/song/pata-pata/1440839730',
      'https://embed.music.apple.com/us/song/pata-pata/1440839730',
      175,
    ],
    [
      'https://music.apple.com/us/album/pata-pata/1440839718?ls=1',
      'https://embed.music.apple.com/us/album/pata-pata/1440839718',
      450,
    ],
    [
      'https://music.apple.com/us/playlist/afrobeat/pl.u-abc123',
      'https://embed.music.apple.com/us/playlist/afrobeat/pl.u-abc123',
      450,
    ],
  ])('embeds the Apple Music link %s', (link, src, height) => {
    expect(embedFor(link)).toEqual({ provider: 'apple', src, size: { height } })
  })

  it('embeds a SoundCloud track', () => {
    expect(embedFor('https://soundcloud.com/miriam-makeba/pata-pata?si=abc')).toEqual({
      provider: 'soundcloud',
      src: 'https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fmiriam-makeba%2Fpata-pata&visual=false',
      size: { height: 166 },
    })
  })

  it('embeds a SoundCloud set, taller', () => {
    expect(embedFor('https://m.soundcloud.com/miriam-makeba/sets/best-of')).toMatchObject({
      provider: 'soundcloud',
      size: { height: 450 },
    })
  })

  it.each([
    ['Bandcamp', 'https://miriam.bandcamp.com/track/pata-pata'],
    ['a short Spotify link', 'https://spotify.link/abc123'],
    ['a short SoundCloud link', 'https://on.soundcloud.com/abc123'],
    ['an http link', `http://open.spotify.com/track/${SPOTIFY_ID}`],
    ['a lookalike host', `https://open.spotify.com.evil.io/track/${SPOTIFY_ID}`],
    ['a host ending in a real one', `https://evilopen.spotify.com/track/${SPOTIFY_ID}`],
    ['a Spotify artist page', `https://open.spotify.com/artist/${SPOTIFY_ID}`],
    ['a malformed Spotify id', 'https://open.spotify.com/track/abc"onload=x'],
    ['a malformed YouTube id', 'https://www.youtube.com/watch?v=abc'],
    ['a YouTube channel', 'https://www.youtube.com/@miriammakeba'],
    ['a YouTube playlist', 'https://www.youtube.com/playlist?list=PL123'],
    ['an Apple Music artist', 'https://music.apple.com/us/artist/miriam-makeba/1234'],
    ['a SoundCloud artist', 'https://soundcloud.com/miriam-makeba'],
    ['a SoundCloud likes page', 'https://soundcloud.com/miriam-makeba/likes'],
    ['not a link', 'pata pata'],
  ])('gives no player for %s', (_, link) => {
    expect(embedFor(link)).toBeNull()
  })
})

describe('serviceName', () => {
  it.each([
    [`https://open.spotify.com/track/${SPOTIFY_ID}`, 'Spotify'],
    ['https://spotify.link/abc', 'Spotify'],
    [`https://youtu.be/${YT_ID}`, 'YouTube'],
    ['https://music.youtube.com/watch?v=x', 'YouTube'],
    ['https://music.apple.com/us/song/x/1', 'Apple Music'],
    ['https://on.soundcloud.com/abc', 'SoundCloud'],
    ['https://miriam.bandcamp.com/track/pata-pata', 'Bandcamp'],
    ['https://www.example.org/song', 'example.org'],
  ])('names %s as %s', (link, name) => {
    expect(serviceName(link)).toBe(name)
  })
})

describe('isShortLink', () => {
  it('spots short share links, with or without https://', () => {
    expect(isShortLink('https://spotify.link/abc')).toBe(true)
    expect(isShortLink('on.soundcloud.com/abc')).toBe(true)
    expect(isShortLink(' spoti.fi/abc')).toBe(true)
  })

  it('leaves full links alone', () => {
    expect(isShortLink(`https://open.spotify.com/track/${SPOTIFY_ID}`)).toBe(false)
    expect(isShortLink(`youtu.be/${YT_ID}`)).toBe(false)
    expect(isShortLink('')).toBe(false)
  })
})
