/** Member colours. Lowercase hex: firestore.rules only accepts `#rrggbb` in lowercase. */
export const PALETTE = [
  '#c0392b', // red
  '#2471a3', // blue
  '#1e8449', // green
  '#b9770e', // amber
  '#7d3c98', // purple
  '#117a65', // teal
  '#a04000', // rust
  '#2e4053', // slate
] as const

export const MAX_NAME_LENGTH = 40

/** A colour nobody else uses yet, or a stable pick per user if they're all taken (or unknown). */
export function defaultColour(uid: string, usedColours: readonly string[] = []): string {
  const free = PALETTE.find((c) => !usedColours.includes(c))
  if (free && usedColours.length > 0) return free
  let hash = 0
  for (const ch of uid) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return PALETTE[hash % PALETTE.length]
}

/** The trimmed name if it's acceptable, otherwise null. Mirrors validProfile() in the rules. */
export function cleanDisplayName(name: string): string | null {
  const trimmed = name.trim()
  return trimmed.length >= 1 && trimmed.length <= MAX_NAME_LENGTH ? trimmed : null
}
