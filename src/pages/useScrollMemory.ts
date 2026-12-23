import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'

/** Where the positions wait while the page reloads. */
export const SCROLL_KEY = 'scroll-positions'

/** How long to wait for a page to load enough to get back to its old position. */
const RESTORE_MS = 3000

/** What a reader does to take over from a restore that's still waiting. */
const TAKEOVERS = ['pointerdown', 'wheel', 'keydown'] as const

/**
 * Opens each new page at the top, and goes back to where the reader was on Back, Forward and
 * reload. The browser only does that for the document, and on phones #root scrolls instead (see
 * index.css). On laptops #root doesn't scroll, so this does nothing there.
 */
export function useScrollMemory() {
  const { key, pathname } = useLocation()
  const type = useNavigationType()
  const entry = useRef({ key, type })
  const positions = useRef<Map<string, number> | null>(null)

  useLayoutEffect(() => {
    entry.current = { key, type }
  })

  useEffect(() => {
    const root = document.getElementById('root')
    if (!root) return
    const onScroll = () => positions.current?.set(entry.current.key, root.scrollTop)
    const onLeave = () => write(positions.current ?? new Map())
    root.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pagehide', onLeave)
    return () => {
      root.removeEventListener('scroll', onScroll)
      window.removeEventListener('pagehide', onLeave)
    }
  }, [])

  // Only when the page itself changes: the skip link's #main is a new entry on the same page.
  useLayoutEffect(() => {
    const root = document.getElementById('root')
    if (!root) return
    positions.current ??= read()
    const { key, type } = entry.current
    const target = type === 'POP' ? (positions.current.get(key) ?? 0) : 0
    root.scrollTop = target
    if (root.scrollTop >= target - 1) return

    // The page isn't tall enough yet: its data is still loading.
    let frame = 0
    const giveUp = performance.now() + RESTORE_MS
    const stop = () => {
      cancelAnimationFrame(frame)
      for (const type of TAKEOVERS) window.removeEventListener(type, stop)
    }
    const retry = () => {
      root.scrollTop = target
      if (root.scrollTop >= target - 1 || performance.now() > giveUp) stop()
      else frame = requestAnimationFrame(retry)
    }
    frame = requestAnimationFrame(retry)
    for (const type of TAKEOVERS) window.addEventListener(type, stop, { passive: true })
    return stop
  }, [pathname])
}

// Storage can be blocked or full; the positions are then only lost on reload.
function read(): Map<string, number> {
  try {
    return new Map(JSON.parse(sessionStorage.getItem(SCROLL_KEY) ?? '[]') as [string, number][])
  } catch {
    return new Map()
  }
}

function write(positions: Map<string, number>) {
  try {
    sessionStorage.setItem(SCROLL_KEY, JSON.stringify([...positions]))
  } catch {
    // See above.
  }
}
