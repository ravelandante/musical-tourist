import { useEffect, useState } from 'react'
import { embedFor, normaliseLink } from '@/domain'

/** How long the link has to sit still before its player is previewed. */
const PREVIEW_DELAY_MS = 400

/**
 * The link to preview a player for: the typed link once it has settled and can be embedded, so a
 * half-typed link doesn't load a stream of players.
 */
export function usePreviewLink(text: string): string | null {
  const link = normaliseLink(text)
  const playable = embedFor(link) ? link : null
  const [settled, setSettled] = useState(playable)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(playable), PREVIEW_DELAY_MS)
    return () => clearTimeout(timer)
  }, [playable])
  return playable && settled === playable ? playable : null
}
