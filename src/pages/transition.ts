import type { MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { reducedMotion } from './motion'

/** The shared name an element carries while it morphs into another across a navigation. */
export const MORPH_NAME = 'round-morph'

/** On <html> while a transition runs, so the header and tab bar can hold still (see index.css). */
export const TRANSITION_CLASS = 'page-transition'

/** How long to hold the old page while the new one's morph target loads. */
export const ARRIVAL_WAIT_MS = 400

/** A round's stamp in the Journal, for its ticket to grow out of or shrink back into. */
export const stampOf = (n: number) => `.journal-stamp[data-round="${n}"] .stamp`

export interface TransitionOptions {
  /**
   * One element that grows into another, as selectors: `from` on this page, `to` on the next.
   * If `to` doesn't turn up within ARRIVAL_WAIT_MS, the pages just fade.
   */
  morph?: { from: string; to: string }
}

/**
 * Makes onClicks for Links and NavLinks that run their navigation as a view transition:
 * `onClick={transition('/map')}`. Each leaves the click to its link (an instant navigation) when
 * the browser can't do view transitions, the viewer asked for less motion, or it isn't a plain
 * left click.
 */
export function useTransitionClick() {
  const navigate = useNavigate()
  const location = useLocation()

  return (to: string, options: TransitionOptions = {}) =>
    (e: MouseEvent<HTMLAnchorElement>) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        (e.currentTarget.target && e.currentTarget.target !== '_self') ||
        location.pathname === to ||
        typeof document.startViewTransition !== 'function' ||
        reducedMotion()
      ) {
        return
      }
      e.preventDefault()

      const { morph } = options
      const named: (HTMLElement | SVGElement)[] = []
      const name = (el: Element | null) => {
        if (el instanceof HTMLElement || el instanceof SVGElement) {
          el.style.viewTransitionName = MORPH_NAME
          named.push(el)
        }
      }
      if (morph) name(document.querySelector(morph.from))
      const root = document.documentElement
      root.classList.add(TRANSITION_CLASS)

      const transition = document.startViewTransition(async () => {
        flushSync(() => navigate(to))
        if (morph) name(await arrival(morph.to))
      })
      // A transition that gets skipped (say, by another one starting) rejects these; that's fine.
      transition.ready.catch(() => {})
      const unname = () => {
        for (const el of named) el.style.viewTransitionName = ''
        root.classList.remove(TRANSITION_CLASS)
      }
      transition.finished.then(unname, unname)
    }
}

/** The first element matching `selector`, once it's in the page, or null after the wait. */
function arrival(selector: string): Promise<Element | null> {
  const found = document.querySelector(selector)
  if (found) return Promise.resolve(found)
  return new Promise((resolve) => {
    const done = (el: Element | null) => {
      observer.disconnect()
      clearTimeout(timer)
      resolve(el)
    }
    const observer = new MutationObserver(() => {
      const el = document.querySelector(selector)
      if (el) done(el)
    })
    observer.observe(document.body, { childList: true, subtree: true })
    const timer = setTimeout(() => done(null), ARRIVAL_WAIT_MS)
  })
}
