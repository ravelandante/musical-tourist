/**
 * Players for song links. The player's address is only ever built from a fixed list of
 * services, with each id checked against a strict pattern, so a crafted link can't put an
 * arbitrary page into a frame.
 */

export type EmbedProvider = 'spotify' | 'youtube' | 'apple' | 'soundcloud'

export interface EmbedPlayer {
  provider: EmbedProvider
  src: string
  /** A fixed height in px, or a 16:9 box that scales with the width. */
  size: { height: number } | { aspect: '16 / 9' }
}

const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/
const SOUNDCLOUD_NAME = /^[A-Za-z0-9_-]+$/
const APPLE_SEGMENT = /^[A-Za-z0-9._~%-]+$/
const APPLE_ID = /^(\d+|pl\.[A-Za-z0-9-]+)$/

/** SoundCloud pages under an artist that aren't tracks. */
const SOUNDCLOUD_NOT_TRACKS = new Set([
  'sets',
  'tracks',
  'albums',
  'likes',
  'reposts',
  'popular-tracks',
  'followers',
  'following',
  'comments',
])

/** The player for a song link, or null if it isn't one we can embed. */
export function embedFor(link: string): EmbedPlayer | null {
  const url = parseHttps(link)
  if (!url) return null
  const host = url.hostname.replace(/^www\./, '')
  const parts = url.pathname.split('/').filter(Boolean)

  if (host === 'open.spotify.com') return spotify(parts)
  if (host === 'youtu.be') return youtube(parts[0], url)
  if (['youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
    if (url.pathname === '/watch') return youtube(url.searchParams.get('v'), url)
    if (['shorts', 'live', 'embed'].includes(parts[0])) return youtube(parts[1], url)
    return null
  }
  if (host === 'music.apple.com') return apple(parts, url)
  if (host === 'soundcloud.com' || host === 'm.soundcloud.com') return soundcloud(parts)
  return null
}

function spotify(parts: string[]): EmbedPlayer | null {
  if (/^intl-[a-z]{2}(-[a-z]{2})?$/i.test(parts[0] ?? '')) parts = parts.slice(1)
  const [type, id] = parts
  if (parts.length !== 2 || !['track', 'album', 'playlist'].includes(type)) return null
  if (!SPOTIFY_ID.test(id)) return null
  return {
    provider: 'spotify',
    src: `https://open.spotify.com/embed/${type}/${id}`,
    size: { height: type === 'track' ? 152 : 352 },
  }
}

function youtube(id: string | null | undefined, url: URL): EmbedPlayer | null {
  if (!id || !YOUTUBE_ID.test(id)) return null
  const start = startSeconds(url.searchParams.get('t') ?? url.searchParams.get('start'))
  return {
    provider: 'youtube',
    src: `https://www.youtube-nocookie.com/embed/${id}${start ? `?start=${start}` : ''}`,
    size: { aspect: '16 / 9' },
  }
}

/** YouTube start times: "90", "90s", "1m30s" or "1h2m3s". */
function startSeconds(t: string | null): number {
  const match = t?.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/)
  if (!match) return 0
  const [, h = '0', m = '0', s = '0'] = match
  return Number(h) * 3600 + Number(m) * 60 + Number(s)
}

function apple(parts: string[], url: URL): EmbedPlayer | null {
  const [country, type] = parts
  if (!/^[a-z]{2}$/.test(country ?? '') || !['song', 'album', 'playlist'].includes(type)) {
    return null
  }
  if (parts.length < 3 || parts.length > 4 || !parts.every((p) => APPLE_SEGMENT.test(p))) {
    return null
  }
  if (!APPLE_ID.test(parts[parts.length - 1])) return null
  const track = url.searchParams.get('i')
  const query = track && /^\d+$/.test(track) ? `?i=${track}` : ''
  const single = type === 'song' || query !== ''
  return {
    provider: 'apple',
    src: `https://embed.music.apple.com/${parts.join('/')}${query}`,
    size: { height: single ? 175 : 450 },
  }
}

function soundcloud(parts: string[]): EmbedPlayer | null {
  const isTrack = parts.length === 2 && !SOUNDCLOUD_NOT_TRACKS.has(parts[1])
  const isSet = parts.length === 3 && parts[1] === 'sets'
  if ((!isTrack && !isSet) || !parts.every((p) => SOUNDCLOUD_NAME.test(p))) return null
  const page = `https://soundcloud.com/${parts.join('/')}`
  return {
    provider: 'soundcloud',
    src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(page)}&visual=false`,
    size: { height: isSet ? 450 : 166 },
  }
}

const SERVICE_NAMES: [RegExp, string][] = [
  [/(^|\.)spotify\.com$|^spotify\.link$|^spoti\.fi$/, 'Spotify'],
  [/(^|\.)youtube\.com$|^youtu\.be$/, 'YouTube'],
  [/^music\.apple\.com$/, 'Apple Music'],
  [/(^|\.)soundcloud\.com$|^snd\.sc$/, 'SoundCloud'],
  [/(^|\.)bandcamp\.com$/, 'Bandcamp'],
]

/** The service's name for a link ("Spotify"), or its bare host name if it isn't one we know. */
export function serviceName(link: string): string {
  const url = parseHttps(link)
  if (!url) return 'the web'
  const host = url.hostname.replace(/^www\./, '')
  return SERVICE_NAMES.find(([pattern]) => pattern.test(host))?.[1] ?? host
}

const SHORT_LINK_HOSTS = new Set(['spotify.link', 'spoti.fi', 'on.soundcloud.com', 'snd.sc'])

/** Share links that hide the real address, which the browser can't follow to make a player. */
export function isShortLink(link: string): boolean {
  const url = parseHttps(link.includes('://') ? link : `https://${link.trim()}`)
  return url !== null && SHORT_LINK_HOSTS.has(url.hostname)
}

function parseHttps(link: string): URL | null {
  try {
    const url = new URL(link)
    return url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}
