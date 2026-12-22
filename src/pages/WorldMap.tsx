import { geoEqualEarth } from 'd3-geo'
import type { GeoJsonObject } from 'geojson'
import { useState, type KeyboardEvent } from 'react'
import {
  ComposableMap,
  Geographies,
  Geography,
  Marker,
  Sphere,
  ZoomableGroup,
  useZoomPanContext,
} from 'react-simple-maps'
import type { Topology } from 'topojson-specification'
import { countries, countriesByCode, type Country } from '@/data/countries'

/** Served from public/; built by `npm run build:countries`. */
export const MAP_URL = '/world-50m.topo.json'

const WIDTH = 800
const HEIGHT = 390
const projection = geoEqualEarth().fitSize([WIDTH, HEIGHT], { type: 'Sphere' })
const MIN_ZOOM = 1
const MAX_ZOOM = 8
const START = { center: [0, 0] as [number, number], zoom: 1 }

const tinyPlaces = countries.filter((c) => c.tiny)

interface Props {
  /** The map file: a URL, or the parsed TopoJSON (tests pass it directly). */
  geography?: string | Topology
  selected: string | null
  onSelect: (code: string) => void
}

/** The world, one shape per place, with dots for places too small to tap. Pans and zooms. */
export function WorldMap({ geography = MAP_URL, selected, onSelect }: Props) {
  const [view, setView] = useState(START)
  const zoomBy = (factor: number) =>
    setView((v) => ({
      ...v,
      zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * factor)),
    }))

  return (
    <div className="world-map">
      <ComposableMap
        projection={projection}
        width={WIDTH}
        height={HEIGHT}
        role="group"
        aria-label="World map"
      >
        <Sphere className="map-sea" />
        <ZoomableGroup
          center={view.center}
          zoom={view.zoom}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          translateExtent={[
            [0, 0],
            [WIDTH, HEIGHT],
          ]}
          onMoveEnd={({ coordinates, zoom }) => {
            if (coordinates && zoom) setView({ center: coordinates, zoom })
          }}
        >
          {/* The library reads TopoJSON, though its type only names GeoJSON. */}
          <Geographies geography={geography as string | GeoJsonObject}>
            {({ geographies }) =>
              geographies.map((geo) => {
                const country = countriesByCode.get(String(geo.id))
                if (!country) return null
                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    className="map-country"
                    data-selected={country.code === selected}
                    data-code={country.code}
                    // Tiny places are tapped through their dot instead.
                    {...(country.tiny
                      ? { 'aria-hidden': true }
                      : pressable(country, selected, onSelect))}
                  />
                )
              })
            }
          </Geographies>
          {tinyPlaces.map((c) => (
            <TinyDot key={c.code} country={c} selected={selected} onSelect={onSelect} />
          ))}
        </ZoomableGroup>
      </ComposableMap>
      <div className="map-controls">
        <button type="button" onClick={() => zoomBy(2)} aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={() => zoomBy(0.5)} aria-label="Zoom out">
          −
        </button>
        <button type="button" onClick={() => setView(START)}>
          Reset
        </button>
      </div>
    </div>
  )
}

/** A dot that stays the same size on screen at any zoom, with a larger invisible tap area. */
function TinyDot(props: {
  country: Country
  selected: string | null
  onSelect: Props['onSelect']
}) {
  const { country, selected, onSelect } = props
  const { k } = useZoomPanContext()
  return (
    <Marker
      coordinates={country.label}
      className="map-dot"
      data-selected={country.code === selected}
      data-code={country.code}
      {...pressable(country, selected, onSelect)}
    >
      <circle className="map-dot-hit" r={10 / k} />
      <circle className="map-dot-mark" r={3 / k} />
    </Marker>
  )
}

/** Makes a shape behave like a toggle button named after its place. */
function pressable(country: Country, selected: string | null, onSelect: Props['onSelect']) {
  return {
    role: 'button',
    tabIndex: 0,
    'aria-label': country.name,
    'aria-pressed': country.code === selected,
    onClick: () => onSelect(country.code),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onSelect(country.code)
      }
    },
  }
}
