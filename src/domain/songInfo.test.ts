import { describe, expect, it } from 'vitest'
import { readSongInfo, songLookup } from '@/domain/songInfo'

const SPOTIFY_ID = '4uLU6hMCjMI75M1A2tKUQC'
const YT_ID = 'dQw4w9WgXcQ'

describe('songLookup', () => {
  it.each([
    [
      `https://youtu.be/${YT_ID}?si=tracking&t=90`,
      `https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D${YT_ID}`,
    ],
    [
      `https://open.spotify.com/intl-de/track/${SPOTIFY_ID}?si=tracking`,
      `https://open.spotify.com/oembed?format=json&url=https%3A%2F%2Fopen.spotify.com%2Ftrack%2F${SPOTIFY_ID}`,
    ],
    [
      'https://soundcloud.com/forss/flickermood?si=tracking',
      'https://soundcloud.com/oembed?format=json&url=https%3A%2F%2Fsoundcloud.com%2Fforss%2Fflickermood',
    ],
    [
      'https://music.apple.com/za/album/pata-pata/1440839718?i=1440839730',
      'https://itunes.apple.com/lookup?id=1440839730&country=za',
    ],
    [
      'https://music.apple.com/us/song/pata-pata/1440839730',
      'https://itunes.apple.com/lookup?id=1440839730&country=us',
    ],
  ])('looks up %s', (link, url) => {
    expect(songLookup(link)?.url).toBe(url)
  })

  it.each([
    ['Bandcamp', 'https://miriam.bandcamp.com/track/pata-pata'],
    ['a short link', 'https://spotify.link/abc'],
    ['a Spotify album', `https://open.spotify.com/album/${SPOTIFY_ID}`],
    ['an Apple Music album', 'https://music.apple.com/us/album/pata-pata/1440839718'],
    ['a SoundCloud set', 'https://soundcloud.com/miriam-makeba/sets/best-of'],
    ['a half-typed link', 'https://youtu.be/abc'],
  ])('has nowhere to look up %s', (_, link) => {
    expect(songLookup(link)).toBeNull()
  })
})

describe('readSongInfo', () => {
  it.each([
    [
      'Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)',
      'Rick Astley',
      'Never Gonna Give You Up',
      'Rick Astley',
    ],
    ['Never Gonna Give You Up', 'Rick Astley - Topic', 'Never Gonna Give You Up', 'Rick Astley'],
    ['Part 1 - Part 2', 'Fela Kuti - Topic', 'Part 1 - Part 2', 'Fela Kuti'],
    ['Pata Pata [Official Audio]', 'MiriamMakebaVEVO', 'Pata Pata', 'Miriam Makeba'],
    ['Pata Pata - Miriam Makeba', 'MiriamMakebaVEVO', 'Pata Pata', 'Miriam Makeba'],
    [
      'Miriam Makeba – "Pata Pata" | Official Music Video',
      'Some Label',
      'Pata Pata',
      'Miriam Makeba',
    ],
    [
      'Miriam Makeba - Pata Pata (Live in Paris)',
      'Some Label',
      'Pata Pata (Live in Paris)',
      'Miriam Makeba',
    ],
    ['Jay-Z live', 'Uploader', 'Jay-Z live', 'Uploader'],
    ['(Official Video)', 'Band', '(Official Video)', 'Band'],
  ])('reads the YouTube title %s from %s', (videoTitle, channel, title, artist) => {
    expect(readSongInfo('youtube', { title: videoTitle, author_name: channel })).toEqual({
      title,
      artist,
    })
  })

  it('reads a Spotify title, which comes without an artist', () => {
    expect(readSongInfo('spotify', { title: 'Pata Pata' })).toEqual({
      title: 'Pata Pata',
      artist: '',
    })
  })

  it('splits a SoundCloud title, using the author when given', () => {
    expect(readSongInfo('soundcloud', { title: 'Flickermood by Forss' })).toEqual({
      title: 'Flickermood',
      artist: 'Forss',
    })
    expect(
      readSongInfo('soundcloud', {
        title: 'Stand by Me by Side by Side',
        author_name: 'Side by Side',
      }),
    ).toEqual({ title: 'Stand by Me', artist: 'Side by Side' })
  })

  it('reads an Apple Music track', () => {
    const data = {
      resultCount: 1,
      results: [{ trackName: 'Pata Pata', artistName: 'Miriam Makeba' }],
    }
    expect(readSongInfo('apple', data)).toEqual({ title: 'Pata Pata', artist: 'Miriam Makeba' })
  })

  it.each([null, 'nope', {}, { results: [] }, { title: 3 }])('gives nothing for %j', (data) => {
    expect(readSongInfo('apple', data)).toBeNull()
    expect(readSongInfo('youtube', data)).toBeNull()
  })
})
