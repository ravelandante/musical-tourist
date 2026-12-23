import { embedFor, type EmbedProvider } from './embed'

/** What a service says about a song link. Either part is '' when it doesn't say. */
export interface SongInfo {
  title: string
  artist: string
}

export interface SongLookup {
  provider: EmbedProvider
  /** Answers with JSON that `readSongInfo` understands, and allows requests from the browser. */
  url: string
}

/**
 * Where to look up a link's title and artist, or null if there's nowhere: Bandcamp and short
 * links have no usable lookup, and an album or playlist has no single song to name. Built from
 * the checked player address rather than the raw link, so tracking parameters aren't passed on.
 */
export function songLookup(link: string): SongLookup | null {
  const player = embedFor(link)
  if (!player) return null
  const { provider } = player
  const src = new URL(player.src)
  const parts = src.pathname.split('/').filter(Boolean)
  const oembed = (endpoint: string, page: string) => ({
    provider,
    url: `${endpoint}?format=json&url=${encodeURIComponent(page)}`,
  })

  switch (provider) {
    case 'youtube':
      return oembed(
        'https://www.youtube.com/oembed',
        `https://www.youtube.com/watch?v=${parts[parts.length - 1]}`,
      )
    case 'spotify': {
      const [, type, id] = parts
      if (type !== 'track') return null
      return oembed('https://open.spotify.com/oembed', `https://open.spotify.com/track/${id}`)
    }
    case 'soundcloud': {
      const page = src.searchParams.get('url') ?? ''
      if (page.includes('/sets/')) return null
      return oembed('https://soundcloud.com/oembed', page)
    }
    case 'apple': {
      const [country, type] = parts
      const id = src.searchParams.get('i') ?? (type === 'song' ? parts[parts.length - 1] : null)
      if (!id) return null
      return { provider, url: `https://itunes.apple.com/lookup?id=${id}&country=${country}` }
    }
  }
}

/** Reads a lookup's answer. Null if it holds nothing useful. */
export function readSongInfo(provider: EmbedProvider, data: unknown): SongInfo | null {
  const info = read(provider, data)
  return info.title || info.artist ? info : null
}

function read(provider: EmbedProvider, data: unknown): SongInfo {
  if (provider === 'apple') {
    const results = field(data, 'results')
    const track: unknown = Array.isArray(results) ? results[0] : null
    return { title: text(track, 'trackName'), artist: text(track, 'artistName') }
  }
  const title = text(data, 'title')
  const author = text(data, 'author_name')
  if (provider === 'youtube') return fromYouTube(title, author)
  if (provider === 'soundcloud') return fromSoundCloud(title, author)
  return { title, artist: '' }
}

const TOPIC = / - Topic$/
/** Words that mark a bracket, or a part after a bar, as being about the video. */
const NOISE = String.raw`\b(?:official|officiel|oficial|lyrics?|audio|video|videoclip|visuali[sz]er|mv|m\/v|hd|hq|4k)\b`
const NOISY_BRACKET = new RegExp(String.raw`\s*[([][^)\]]*${NOISE}[^)\]]*[)\]]`, 'gi')
const NOISY_TAIL = new RegExp(String.raw`\s+\|[^|]*${NOISE}[^|]*$`, 'i')

/**
 * A best guess from a video's title and channel. "Topic" channels are YouTube's own, with the
 * exact title; otherwise it's usually "Artist - Title", or just the title on the artist's channel.
 */
function fromYouTube(videoTitle: string, channel: string): SongInfo {
  if (TOPIC.test(channel)) return { title: videoTitle, artist: channel.replace(TOPIC, '') }

  const artist = channel.endsWith('VEVO')
    ? channel.slice(0, -4).replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    : channel
  // A title that is nothing but noise words is better kept than emptied.
  const cleaned = videoTitle.replace(NOISY_BRACKET, '').replace(NOISY_TAIL, '').trim() || videoTitle
  const split = cleaned.match(/^(.+?)\s+[-–—]\s+(.+)$/)
  if (!split) return { title: unquote(cleaned), artist }

  const [, first, second] = split
  return sameName(second, artist)
    ? { title: unquote(first), artist: second }
    : { title: unquote(second), artist: first }
}

/** SoundCloud titles read "Title by Artist". */
function fromSoundCloud(title: string, author: string): SongInfo {
  const suffix = ` by ${author}`
  if (author && title.endsWith(suffix)) {
    return { title: title.slice(0, -suffix.length), artist: author }
  }
  const at = title.lastIndexOf(' by ')
  return at > 0
    ? { title: title.slice(0, at), artist: title.slice(at + 4) }
    : { title, artist: author }
}

function sameName(a: string, b: string): boolean {
  const plain = (s: string) => s.toLowerCase().replace(/\s+/g, '')
  return plain(a) === plain(b)
}

function unquote(s: string): string {
  return s.match(/^["“'‘](.+)["”'’]$/)?.[1] ?? s
}

function field(data: unknown, key: string): unknown {
  return typeof data === 'object' && data !== null
    ? (data as Record<string, unknown>)[key]
    : undefined
}

function text(data: unknown, key: string): string {
  const value = field(data, key)
  return typeof value === 'string' ? value.trim() : ''
}
