import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import { describe, expect, it } from 'vitest'
import { countries } from '@/data/countries'
import raw from '../../public/world-50m.topo.json?raw'

const topology = JSON.parse(raw) as Topology<{
  countries: GeometryCollection
}>

describe('world map file', () => {
  const geometries = topology.objects.countries.geometries

  it('has exactly one shape per place, keyed by its code', () => {
    const ids = geometries.map((g) => g.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(ids)).toEqual(new Set(countries.map((c) => c.code)))
  })

  it('gives every place an actual outline', () => {
    const { features } = feature(topology, topology.objects.countries)
    for (const f of features) expect(f.geometry?.type, String(f.id)).toMatch(/Polygon$/)
  })

  it('stays light enough for phones', () => {
    expect(raw.length).toBeLessThan(250_000)
  })
})
