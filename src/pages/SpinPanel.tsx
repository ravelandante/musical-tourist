import { useMemo, useState, type ReactNode } from 'react'
import { countries } from '@/data/countries'
import { deadlineOptions, seasonOf, wheelSlices } from '@/domain'
import { spin, SpinError, type SpinResult } from '@/firebase/spin'
import type { Group } from '@/firebase/model'
import { useMemberSeason } from '@/session/useMemberSeason'
import { formatTime } from './format'
import { Wheel } from './Wheel'

type Choice = 'thisSunday' | 'sundayAfter'

/**
 * The deadline picker, a still preview of the wheel, and the Spin button. The spin is saved
 * first; `onSpun` then hands the result over for the wheel to land on. `onBusy` says when a
 * spin is being saved, and again if it fails.
 */
export function SpinPanel({
  uid,
  group,
  onSpun,
  onBusy,
  warning,
}: {
  uid: string
  group: Group
  onSpun: (result: SpinResult) => void
  onBusy?: (busy: boolean) => void
  /** Something to know before spinning, shown right above the button. */
  warning?: ReactNode
}) {
  const [choice, setChoice] = useState<Choice | null>(null)
  const [status, setStatus] = useState<'idle' | 'spinning' | 'error'>('idle')
  const [error, setError] = useState('')

  const tz = group.timezone
  const memberSeason = useMemberSeason(seasonOf(new Date(), tz), uid)
  const slices = useMemo(
    () => wheelSlices(countries, group.state.playedThisCycle, memberSeason?.rejected ?? []),
    [group.state.playedThisCycle, memberSeason],
  )
  const options = deadlineOptions(new Date(), tz, group.config.minDeadlineDays)
  const defaultChoice: Choice =
    options.default.getTime() === options.thisSunday.getTime() ? 'thisSunday' : 'sundayAfter'
  const selected = choice ?? defaultChoice

  async function onSpin() {
    setStatus('spinning')
    onBusy?.(true)
    try {
      onSpun(await spin(uid, options[selected]))
    } catch (err) {
      setError(err instanceof SpinError ? err.message : 'The spin failed. Try again.')
      setStatus('error')
      onBusy?.(false)
    }
  }

  return (
    <>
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
      {memberSeason !== undefined && <Wheel slices={slices} />}
      {warning}
      <p className="spin-action">
        <button className="primary" onClick={onSpin} disabled={status === 'spinning'}>
          {status === 'spinning' ? 'Spinning…' : 'Spin'}
        </button>
      </p>
      {status === 'error' && <p role="alert">{error}</p>}
    </>
  )
}
