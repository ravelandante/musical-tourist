export const CONTINENTS = [
  'Africa',
  'Asia',
  'Europe',
  'North America',
  'South America',
  'Oceania',
] as const

export type Continent = (typeof CONTINENTS)[number]

export interface Country {
  /** ISO 3166-1 alpha-2 (XK for Kosovo). Stored on rounds and in playedThisCycle. */
  code: string
  name: string
  flag: string
  continent: Continent
  subregion: string
  /** Natural Earth label point, [longitude, latitude]. Used for route dots. */
  label: [number, number]
  /** Too small to tap on the world map: show a dot marker instead. */
  tiny: boolean
  /** Natural Earth ADM0_A3 codes of the map shapes that belong to this place. */
  shapes: string[]
}

/** Regional-indicator flag emoji for an alpha-2 code. */
export function flagEmoji(code: string): string {
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)))
}
