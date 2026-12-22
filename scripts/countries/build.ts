/**
 * Builds src/data/countries.json from Natural Earth 1:50m admin-0 countries.
 *
 * Usage: `npm run build:countries`. The download is cached in .cache/.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { geoArea } from 'd3-geo'
import mapshaper from 'mapshaper'
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import { CONTINENTS, flagEmoji, type Continent, type Country } from '../../src/data/country.ts'
import { CONTINENT, EXCLUDE, MERGE_INTO, NAME } from './curation.ts'
import { writeCountriesToRules } from './rules.ts'

const NE_VERSION = 'v5.1.2'
const SOURCE_URL = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NE_VERSION}/geojson/ne_50m_admin_0_countries.geojson`

/** Places with less land than this get a dot marker on the map. */
const TINY_AREA_KM2 = 5_000
const EARTH_RADIUS_KM = 6371.0088

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const cachePath = resolve(
  root,
  `.cache/natural-earth/ne_50m_admin_0_countries-${NE_VERSION}.geojson`,
)
const outPath = resolve(root, 'src/data/countries.json')
const mapPath = resolve(root, 'public/world-50m.topo.json')

/** Share of the map's detail kept when simplifying: enough for borders to look right, light on mobile. */
const MAP_DETAIL = '20%'

interface NeProps {
  ADM0_A3: string
  ISO_A2_EH: string
  NAME: string
  CONTINENT: string
  SUBREGION: string
  LABEL_X: number
  LABEL_Y: number
}
type NeFeature = Feature<Polygon | MultiPolygon, NeProps>

async function load(): Promise<FeatureCollection<Polygon | MultiPolygon, NeProps>> {
  if (!existsSync(cachePath)) {
    console.log(`Downloading Natural Earth ${NE_VERSION}…`)
    const res = await fetch(SOURCE_URL)
    if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`)
    mkdirSync(dirname(cachePath), { recursive: true })
    writeFileSync(cachePath, await res.text())
  }
  return JSON.parse(readFileSync(cachePath, 'utf8'))
}

/** Land area in km². */
function areaKm2(f: NeFeature): number {
  return geoArea(f) * EARTH_RADIUS_KM ** 2
}

const round2 = (n: number) => Math.round(n * 100) / 100

function fail(msg: string): never {
  throw new Error(msg)
}

async function main() {
  const { features } = await load()
  const byA3 = new Map(features.map((f) => [f.properties.ADM0_A3, f]))

  const curated = [EXCLUDE, MERGE_INTO, CONTINENT, NAME].flatMap((t) => Object.keys(t))
  for (const a3 of curated) {
    if (!byA3.has(a3)) fail(`Curation names ${a3}, which isn't in the source data`)
  }

  const countries: Country[] = []
  for (const f of features) {
    const p = f.properties
    const a3 = p.ADM0_A3
    if (EXCLUDE[a3] || MERGE_INTO[a3]) continue

    const merged = Object.entries(MERGE_INTO)
      .filter(([, m]) => m.into === a3)
      .map(([from]) => byA3.get(from)!)
    const area = [f, ...merged].reduce((sum, g) => sum + areaKm2(g), 0)

    const code = p.ISO_A2_EH
    if (!/^[A-Z]{2}$/.test(code)) fail(`${a3} (${p.NAME}) has no usable ISO code: ${code}`)

    const continent = CONTINENT[a3] ?? p.CONTINENT
    if (!CONTINENTS.includes(continent as Continent)) {
      fail(`${a3} (${p.NAME}) has continent "${continent}": add a fix to CONTINENT`)
    }

    countries.push({
      code,
      name: NAME[a3] ?? p.NAME,
      flag: flagEmoji(code),
      continent: continent as Continent,
      subregion: p.SUBREGION,
      label: [round2(p.LABEL_X), round2(p.LABEL_Y)],
      tiny: area < TINY_AREA_KM2,
      shapes: [a3, ...merged.map((m) => m.properties.ADM0_A3)],
    })
  }

  countries.sort((a, b) => a.code.localeCompare(b.code))
  const seen = new Set<string>()
  for (const c of countries) {
    if (seen.has(c.code)) fail(`Duplicate code ${c.code}`)
    seen.add(c.code)
  }

  writeFileSync(outPath, JSON.stringify(countries, null, 2) + '\n')
  writeCountriesToRules(
    resolve(root, 'firestore.rules'),
    countries.map((c) => c.code),
  )
  await writeMap(features, countries)
  const tiny = countries.filter((c) => c.tiny).length
  console.log(
    `Wrote ${countries.length} places (${tiny} tiny) from ${features.length} shapes ` +
      `(${Object.keys(EXCLUDE).length} excluded, ${Object.keys(MERGE_INTO).length} merged)`,
  )
}

/**
 * Writes the TopoJSON world map: one geometry per place, with its ISO code as the id.
 * Excluded shapes are dropped, and merged ones are dissolved into the place they belong to.
 */
async function writeMap(features: NeFeature[], countries: Country[]) {
  const codeOf = new Map(countries.flatMap((c) => c.shapes.map((a3) => [a3, c.code] as const)))
  const input = {
    type: 'FeatureCollection',
    features: features.flatMap((f) => {
      const code = codeOf.get(f.properties.ADM0_A3)
      return code ? [{ type: 'Feature', properties: { code }, geometry: f.geometry }] : []
    }),
  }
  const out = await mapshaper.applyCommands(
    `-i in.json -dissolve code -simplify ${MAP_DETAIL} weighted keep-shapes ` +
      `-rename-layers countries -o out.json format=topojson quantization=1e5 id-field=code`,
    { 'in.json': input },
  )
  writeFileSync(mapPath, String(out['out.json']) + '\n')
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
