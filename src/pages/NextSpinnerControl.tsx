import { useId, useState } from 'react'
import { setNextSpinner } from '@/firebase/admin'

/** Admin: choose who spins next, with a confirmation step. */
export function NextSpinnerControl({
  uid,
  memberIds,
  nextSpinnerId,
  name,
}: {
  uid: string
  memberIds: string[]
  nextSpinnerId: string
  name: (uid: string) => string
}) {
  const selectId = useId()
  const [choice, setChoice] = useState(nextSpinnerId)
  const [step, setStep] = useState<'choose' | 'confirm' | 'saving' | 'error'>('choose')
  const others = memberIds.filter((m) => m !== nextSpinnerId)
  const chosen = others.includes(choice) ? choice : (others[0] ?? '')

  if (others.length === 0) return null

  async function onConfirm() {
    setStep('saving')
    try {
      await setNextSpinner(uid, chosen)
      setStep('choose')
    } catch {
      setStep('error')
    }
  }

  if (step === 'confirm' || step === 'saving') {
    return (
      <div className="admin-confirm" role="group" aria-label="Confirm next spinner">
        <p>
          Make <strong>{name(chosen)}</strong> the next spinner, instead of {name(nextSpinnerId)}?
          The turn order carries on from them.
        </p>
        <button onClick={onConfirm} disabled={step === 'saving'}>
          {step === 'saving' ? 'Saving…' : `Yes, ${name(chosen)} spins next`}
        </button>{' '}
        <button onClick={() => setStep('choose')} disabled={step === 'saving'}>
          Cancel
        </button>
      </div>
    )
  }

  return (
    <div className="admin-control">
      <label htmlFor={selectId}>Spins next instead</label>{' '}
      <select id={selectId} value={chosen} onChange={(e) => setChoice(e.target.value)}>
        {others.map((m) => (
          <option key={m} value={m}>
            {name(m)}
          </option>
        ))}
      </select>{' '}
      <button onClick={() => setStep('confirm')}>Set next spinner</button>
      {step === 'error' && <p role="alert">That didn't save. Try again.</p>}
    </div>
  )
}
