import { useState } from 'react'
import { Link } from 'react-router'
import { countryLabel } from './format'
import { WorldMap } from './WorldMap'

/** The map page. Loaded on demand, since the map and its data are the heaviest part of the app. */
export default function MapPage() {
  const [selected, setSelected] = useState<string | null>(null)

  return (
    <main className="page page-wide">
      <p>
        <Link to="/">← This round</Link>
      </p>
      <h1>Map</h1>
      <WorldMap selected={selected} onSelect={setSelected} />
      <p aria-live="polite">{selected ? countryLabel(selected) : 'Tap a country.'}</p>
    </main>
  )
}
