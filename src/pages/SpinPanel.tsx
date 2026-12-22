import { useState } from 'react'
import { deadlineOptions } from '@/domain'
import { spin, SpinError } from '@/firebase/spin'
import type { Group } from '@/firebase/model'
import { formatTime } from './format'

type Choice = 'thisSunday' | 'sundayAfter'

/** The deadline picker and a plain Spin button (the wheel comes in roadmap step 17). */
export function SpinPanel({ uid, group }: { uid: string; group: Group }) {
  const [choice, setChoice] = useState<Choice | null>(null)
  const [status, setStatus] = useState<'idle' | 'spinning' | 'error'>('idle')
  const [error, setError] = useState('')

  const tz = group.timezone
  const options = deadlineOptions(new Date(), tz, group.config.minDeadlineDays)
  const defaultChoice: Choice =
    options.default.getTime() === options.thisSunday.getTime() ? 'thisSunday' : 'sundayAfter'
  const selected = choice ?? defaultChoice

  async function onSpin() {
    setStatus('spinning')
    try {
      await spin(uid, options[selected])
      // The round appears through the live group listener.
    } catch (err) {
      setError(err instanceof SpinError ? err.message : 'The spin failed. Try again.')
      setStatus('error')
    }
  }

  return (
    <section aria-labelledby="spin-heading">
      <h2 id="spin-heading">Your turn to spin</h2>
      <fieldset className="deadline">
        <legend>Deadline</legend>
        {(['thisSunday', 'sundayAfter'] as const).map((key) => (
          <label key={key} className="option">
            <input
              type="radio"
              name="deadline"
              value={key}
              checked={selected === key}
              onChange={() => setChoice(key)}
            />
            {formatTime(options[key], tz)}
          </label>
        ))}
      </fieldset>
      <p>
        <button onClick={onSpin} disabled={status === 'spinning'}>
          {status === 'spinning' ? 'Spinning…' : 'Spin'}
        </button>
      </p>
      {status === 'error' && <p role="alert">{error}</p>}
    </section>
  )
}
