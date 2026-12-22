/**
 * Keeps the country list in firestore.rules in step with src/data/countries.json. The rules need
 * the whole list to check that a spun country exists and that a refill is genuine.
 *
 * `npm run build:countries` rewrites the block; scripts/countries/rules.test.ts fails if it drifts.
 */
import { readFileSync, writeFileSync } from 'node:fs'

export const BEGIN = '    // BEGIN GENERATED COUNTRIES (npm run build:countries)'
export const END = '    // END GENERATED COUNTRIES'

const PER_LINE = 14

/** The rules function listing every code, as it appears between the markers. */
export function countriesBlock(codes: readonly string[]): string {
  const lines: string[] = []
  for (let i = 0; i < codes.length; i += PER_LINE) {
    const chunk = codes.slice(i, i + PER_LINE).map((c) => `'${c}'`)
    lines.push(`        ${chunk.join(', ')}${i + PER_LINE < codes.length ? ',' : ''}`)
  }
  return ['    function allCountries() {', '      return [', ...lines, '      ];', '    }'].join(
    '\n',
  )
}

/** The codes currently listed between the markers. */
export function codesInRules(rules: string): string[] {
  const start = rules.indexOf(BEGIN)
  const end = rules.indexOf(END)
  if (start < 0 || end < start) throw new Error('Country markers not found in firestore.rules')
  return [...rules.slice(start, end).matchAll(/'([A-Z]{2})'/g)].map((m) => m[1])
}

/** Rewrites the block in the rules file at `path`. */
export function writeCountriesToRules(path: string, codes: readonly string[]) {
  const rules = readFileSync(path, 'utf8')
  const start = rules.indexOf(BEGIN)
  const end = rules.indexOf(END)
  if (start < 0 || end < start) throw new Error(`Country markers not found in ${path}`)
  const next = rules.slice(0, start) + `${BEGIN}\n${countriesBlock(codes)}\n` + rules.slice(end)
  writeFileSync(path, next)
}
