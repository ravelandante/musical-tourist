import { useEffect, useEffectEvent, useState } from 'react'
import { readSongInfo, songLookup, type SongInfo } from '@/domain'

/** How long the link has to sit still before it's looked up. */
const SETTLE_MS = 400
/** After this the member is better off typing. */
const GIVE_UP_MS = 3000

/**
 * Looks up the title and artist of a song link once it has settled. `onSettled` hears about every
 * settled link, with null when there was nothing to find or the lookup failed. Pass a null link
 * to look nothing up.
 */
export function useSongInfo(
  link: string | null,
  onSettled: (info: SongInfo | null) => void,
): { looking: boolean; info: SongInfo | null } {
  const [result, setResult] = useState<{ link: string; info: SongInfo | null } | null>(null)
  const settle = useEffectEvent((settled: string, info: SongInfo | null) => {
    setResult({ link: settled, info })
    onSettled(info)
  })

  useEffect(() => {
    if (link === null) return
    let stale = false
    const controller = new AbortController()
    let giveUp: ReturnType<typeof setTimeout> | undefined
    const timer = setTimeout(async () => {
      giveUp = setTimeout(() => controller.abort(), GIVE_UP_MS)
      const info = await fetchSongInfo(link, controller.signal)
      clearTimeout(giveUp)
      if (!stale) settle(link, info)
    }, SETTLE_MS)
    return () => {
      stale = true
      clearTimeout(timer)
      clearTimeout(giveUp)
      controller.abort()
    }
  }, [link])

  const settled = link !== null && result?.link === link
  return {
    looking: link !== null && !settled && songLookup(link) !== null,
    info: settled ? result.info : null,
  }
}

async function fetchSongInfo(link: string, signal: AbortSignal): Promise<SongInfo | null> {
  const lookup = songLookup(link)
  if (!lookup) return null
  try {
    const response = await fetch(lookup.url, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    return response.ok ? readSongInfo(lookup.provider, await response.json()) : null
  } catch {
    return null
  }
}
