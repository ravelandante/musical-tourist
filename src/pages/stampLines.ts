export const NAME_SIZE = 13
/** A rough uppercase glyph width for the display font, as a share of the font size. */
export const GLYPH = 0.66

/** The name on one line, or split over two at the space nearest the middle if it won't fit. */
export function nameLines(name: string, width: number): string[] {
  const upper = name.toUpperCase()
  if (upper.length * NAME_SIZE * GLYPH <= width || !upper.includes(' ')) return [upper]
  const words = upper.split(' ')
  let best = [upper]
  let bestDiff = Infinity
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ')
    const b = words.slice(i).join(' ')
    const diff = Math.abs(a.length - b.length)
    if (diff < bestDiff) {
      best = [a, b]
      bestDiff = diff
    }
  }
  return best
}
