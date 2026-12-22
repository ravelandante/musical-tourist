import { useEffect, useRef, useState } from 'react'
import type { WheelSlice } from '@/domain'
import { Wheel } from './Wheel'

/** A spin or re-roll that has been saved and is waiting for its wheel to land. */
export interface Landing {
  /** Tells one landing from the next, so each gets a fresh wheel. */
  id: number
  kind: 'spin' | 'reroll'
  country: string
  slices: WheelSlice[]
}

/**
 * The wheel landing on a result, over the page. It stays up through the live update that the
 * saved spin causes underneath, until it's closed.
 */
export function SpinLanding({ landing, onClose }: { landing: Landing; onClose: () => void }) {
  const [landed, setLanded] = useState(false)
  const done = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (landed) done.current?.focus()
  }, [landed])

  return (
    <div className="overlay">
      <div role="dialog" aria-modal="true" aria-labelledby="landing-heading">
        <h2 id="landing-heading">{landing.kind === 'spin' ? 'Spinning…' : 'Re-rolling…'}</h2>
        <Wheel
          key={landing.id}
          slices={landing.slices}
          target={landing.country}
          onLanded={() => setLanded(true)}
        />
        {landed && (
          <p>
            <button ref={done} className="primary" onClick={onClose}>
              Done
            </button>
          </p>
        )}
      </div>
    </div>
  )
}
