import { useState } from 'react'
import { voidProblem, type VoidableState } from '@/domain'
import { AdminError, VOID_PROBLEMS, voidSpin } from '@/firebase/admin'
import type { Round } from '@/firebase/model'
import { countryLabel } from './format'

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Admin: void the current spin, with a confirmation that spells out what goes. */
export function VoidControl({
  uid,
  roundId,
  round,
  state,
  name,
}: {
  uid: string
  roundId: string
  round: Round
  state: VoidableState
  name: (uid: string) => string
}) {
  const [step, setStep] = useState<'idle' | 'confirm' | 'saving'>('idle')
  const [error, setError] = useState('')
  const problem = voidProblem(state)
  const country = countryLabel(round.country)

  if (problem) return <p className="note">{VOID_PROBLEMS[problem]}.</p>

  async function onConfirm() {
    setStep('saving')
    setError('')
    try {
      await voidSpin(uid, roundId)
    } catch (e) {
      setError(e instanceof AdminError ? e.message : "That didn't save. Try again.")
      setStep('confirm')
    }
  }

  if (step === 'idle') {
    return (
      <div className="admin-control">
        <button onClick={() => setStep('confirm')}>Void this spin</button>
      </div>
    )
  }

  const songs = Object.keys(round.submissionStatus).length
  const ratings = Object.keys(round.ratedBy).length
  return (
    <div className="admin-confirm" role="group" aria-label="Confirm voiding the spin">
      <p>
        Void round {round.number}’s spin of <strong>{country}</strong>? This deletes the round, with
        its {count(songs, 'song', 'songs')}, {count(ratings, 'rating', 'ratings')} and log. It can't
        be undone.
      </p>
      <p>
        {name(round.spinnerId)} spins again, and {country} goes back in the pool. Re-rolls used in
        this round stay used.
        {round.number > 1 && <> Until the next spin, round {round.number - 1} is current again.</>}
      </p>
      <button onClick={onConfirm} disabled={step === 'saving'}>
        {step === 'saving' ? 'Voiding…' : 'Yes, void the spin'}
      </button>{' '}
      <button onClick={() => setStep('idle')} disabled={step === 'saving'}>
        Cancel
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
