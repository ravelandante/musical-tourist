import { useId, useState } from 'react'
import { deadlineProblem, restatus } from '@/domain'
import { zonedParts, zonedTime } from '@/domain/time'
import { AdminError, changeDeadline, DEADLINE_PROBLEMS } from '@/firebase/admin'
import type { Round } from '@/firebase/model'
import { formatTime } from './format'

const pad = (n: number) => String(n).padStart(2, '0')

/** A time as the date and time fields' values, on the wall clock in `tz`. */
function fieldsAt(date: Date, tz: string) {
  const p = zonedParts(date, tz)
  return {
    date: `${p.year}-${pad(p.month)}-${pad(p.day)}`,
    time: `${pad(p.hour)}:${pad(p.minute)}`,
  }
}

/** The fields' values as an instant, read on the wall clock in `tz`. Invalid if they're empty. */
function fromFields(date: string, time: string, tz: string): Date {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const t = /^(\d{2}):(\d{2})$/.exec(time)
  if (!d || !t) return new Date(NaN)
  return zonedTime(tz, +d[1], +d[2], +d[3], +t[1], +t[2])
}

/** Admin: move the current round's deadline, with a confirmation that shows what it changes. */
export function DeadlineControl({
  uid,
  roundId,
  round,
  tz,
  name,
}: {
  uid: string
  roundId: string
  round: Round
  tz: string
  name: (uid: string) => string
}) {
  const id = useId()
  const current = round.deadline.toDate()
  const [fields, setFields] = useState(() => fieldsAt(current, tz))
  const [step, setStep] = useState<'choose' | 'confirm' | 'saving'>('choose')
  const [error, setError] = useState('')

  const chosen = fromFields(fields.date, fields.time, tz)
  const statuses = Object.fromEntries(
    Object.entries(round.submissionStatus).map(([u, s]) => [
      u,
      { at: s.at.toDate(), late: s.late },
    ]),
  )
  const changes = Number.isNaN(chosen.getTime()) ? {} : restatus(statuses, chosen)

  function onReview() {
    const problem = deadlineProblem(chosen, round.spunAt.toDate(), new Date())
    if (problem) return setError(DEADLINE_PROBLEMS[problem])
    if (chosen.getTime() === current.getTime()) return setError("That's the deadline already")
    setError('')
    setStep('confirm')
  }

  async function onConfirm() {
    setStep('saving')
    try {
      await changeDeadline(uid, roundId, chosen)
      setStep('choose')
    } catch (err) {
      setError(err instanceof AdminError ? err.message : "That didn't save. Try again.")
      setStep('choose')
    }
  }

  if (step !== 'choose') {
    return (
      <div className="admin-confirm" role="group" aria-label="Confirm new deadline">
        <p>
          Move the deadline from {formatTime(current, tz)} to{' '}
          <strong>{formatTime(chosen, tz)}</strong>?
        </p>
        {Object.keys(changes).length === 0 ? (
          <p className="note">Nobody's song changes status.</p>
        ) : (
          <ul>
            {Object.entries(changes).map(([u, late]) => (
              <li key={u}>
                {name(u)}’s song becomes {late ? 'late' : 'on time'}
              </li>
            ))}
          </ul>
        )}
        <button onClick={onConfirm} disabled={step === 'saving'}>
          {step === 'saving' ? 'Saving…' : 'Yes, move the deadline'}
        </button>{' '}
        <button onClick={() => setStep('choose')} disabled={step === 'saving'}>
          Cancel
        </button>
      </div>
    )
  }

  return (
    <div className="admin-control">
      <fieldset>
        <legend>New deadline (group time)</legend>
        <label htmlFor={`${id}-date`}>Date</label>{' '}
        <input
          id={`${id}-date`}
          type="date"
          value={fields.date}
          onChange={(e) => setFields({ ...fields, date: e.target.value })}
        />{' '}
        <label htmlFor={`${id}-time`}>Time</label>{' '}
        <input
          id={`${id}-time`}
          type="time"
          value={fields.time}
          onChange={(e) => setFields({ ...fields, time: e.target.value })}
        />{' '}
        <button type="button" onClick={() => setFields(fieldsAt(new Date(), tz))}>
          Now
        </button>
      </fieldset>
      <button onClick={onReview}>Change deadline</button>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
