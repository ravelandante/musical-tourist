// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/** The colour tokens in index.css: the light ones, then the dark ones over them. */
const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')

function tokens(block: string): Record<string, string> {
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)].map((m) => [m[1], m[2]]),
  )
}

const lightBlock = css.slice(css.indexOf(':root {'), css.indexOf('\n}\n'))
const darkStart = css.indexOf('@media (prefers-color-scheme: dark)')
const darkBlock = css.slice(darkStart, css.indexOf('\n  }\n', darkStart))
const light = tokens(lightBlock)
const themes = { light, dark: { ...light, ...tokens(darkBlock) } }

function luminance(hex: string): number {
  const h = hex.slice(1)
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6)
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** [foreground, background, minimum]: 4.5 for text, 3 for large text and controls (WCAG AA). */
const PAIRS: [string, string, number][] = [
  ['ink', 'paper', 4.5],
  ['ink', 'paper-raised', 4.5],
  ['ink-muted', 'paper', 4.5],
  ['ink-muted', 'paper-raised', 4.5],
  ['link', 'paper', 4.5],
  ['link', 'paper-raised', 4.5],
  ['danger', 'paper', 4.5],
  ['on-accent', 'accent', 4.5],
  ['cover-ink', 'cover', 4.5],
  ['cover-ink-muted', 'cover', 4.5],
  // Large text only (the greyed wheel label).
  ['ink-faint', 'paper', 3],
  ['line-strong', 'paper', 3],
  // Fields and buttons: their outline is all that marks them out.
  ['line-strong', 'paper-raised', 3],
  ['focus', 'paper', 3],
  ['focus', 'paper-raised', 3],
  ['star', 'paper-raised', 3],
  ['map-current', 'map-land', 3],
  ['map-selected', 'map-land', 3],
  ['map-route', 'map-land', 3],
  ['map-route', 'map-visited', 3],
  ['stamp-0', 'paper', 3],
  ['stamp-1', 'paper', 3],
  ['stamp-2', 'paper', 3],
  ['stamp-3', 'paper', 3],
]

describe.each(Object.entries(themes))('the %s theme', (_, theme) => {
  it.each(PAIRS)('%s on %s reaches %s:1', (fg, bg, min) => {
    expect(theme[fg], fg).toBeDefined()
    expect(theme[bg], bg).toBeDefined()
    expect(contrast(theme[fg], theme[bg])).toBeGreaterThanOrEqual(min)
  })
})
