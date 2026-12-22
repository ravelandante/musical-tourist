import { useState } from 'react'
import { canRevealRatings, faceDownCards } from '@/domain'
import { AdminError, flipAllCards, revealRatings } from '@/firebase/admin'
import type { Round } from '@/firebase/model'

type Action = 'flip' | 'reveal'

/**
 * Admin: flip every face-down card at once, and reveal the ratings before everyone has rated.
 * Two separate steps, each with a confirmation: flipping doesn't reveal the ratings, so they can
 * still stay hidden until everyone has rated.
 */
export function RevealControl({
  uid,
  roundId,
  round,
  memberIds,
  name,
}: {
  uid: string
  roundId: string
  round: Round
  memberIds: string[]
  name: (uid: string) => string
}) {
  const [confirming, setConfirming] = useState<Action | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const faceDown = faceDownCards(round, memberIds)
  const canReveal = canRevealRatings(round)
  const unrated = Object.keys(round.submissionStatus).filter((u) => !(u in round.ratedBy))

  async function onConfirm(action: Action) {
    setSaving(true)
    setError('')
    try {
      if (action === 'flip') await flipAllCards(uid, roundId)
      else await revealRatings(uid, roundId)
      setConfirming(null)
    } catch (e) {
      setError(e instanceof AdminError ? e.message : "That didn't save. Try again.")
    } finally {
      setSaving(false)
    }
  }

  if (confirming) {
    const flip = confirming === 'flip'
    return (
      <div
        className="admin-confirm"
        role="group"
        aria-label={flip ? 'Confirm flipping all cards' : 'Confirm revealing ratings'}
      >
        <p>
          {flip ? (
            <>
              Flip {faceDown.length === 1 ? 'the last card' : `all ${faceDown.length} cards left`}:{' '}
              {faceDown.map(name).join(', ')}? Everyone will see the songs. This can't be undone.
            </>
          ) : (
            <>
              Reveal the ratings now?{' '}
              {unrated.length > 0 && <>Still to rate: {unrated.map(name).join(', ')}. </>}
              Everyone will see the scores so far, and any saved later. This can't be undone.
            </>
          )}
        </p>
        <button onClick={() => onConfirm(confirming)} disabled={saving}>
          {saving ? 'Saving…' : flip ? 'Yes, flip them' : 'Yes, reveal the ratings'}
        </button>{' '}
        <button onClick={() => setConfirming(null)} disabled={saving}>
          Cancel
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    )
  }

  if (faceDown.length === 0 && !canReveal) return null

  return (
    <div className="admin-control">
      {faceDown.length > 0 && <button onClick={() => setConfirming('flip')}>Flip all cards</button>}
      {canReveal && <button onClick={() => setConfirming('reveal')}>Reveal ratings now</button>}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
