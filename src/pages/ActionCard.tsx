import type { ReactNode } from 'react'
import { timeLeft, type HomePhase } from '@/domain'
import { useNow } from '@/session/useNow'
import { listNames } from './format'

/**
 * The one thing the page asks of you right now. The pieces that do the work (the spin, your
 * song, the re-roll) come in as slots, so the card only decides the words around them.
 * Give it `key={phase.kind}` so it fades in afresh whenever the phase changes.
 */
export function ActionCard({
  phase,
  countryName,
  deadline,
  name,
  spin,
  song,
  reroll,
}: {
  phase: HomePhase
  /** The current round's country, flag included. */
  countryName?: string
  deadline?: Date
  name: (uid: string) => string
  spin: ReactNode
  /** Your song: the form or what you sent. Always shown when submitting or checked in; in the
   *  spin and present phases only when passed (a late song before your spin, an edit before
   *  your card is flipped). */
  song: ReactNode
  reroll?: ReactNode
}) {
  const now = useNow()
  const left = deadline && timeLeft(deadline, now)

  let body: ReactNode
  switch (phase.kind) {
    case 'spin':
      body = (
        <>
          {spin}
          {phase.unrated && (
            <p className="note">You haven't rated this round yet. The postcards are below.</p>
          )}
          {song}
        </>
      )
      break
    case 'wait-spin':
      body = (
        <>
          <h2>Waiting for {name(phase.spinner)} to spin</h2>
          <p className="action-lead">{name(phase.spinner)} picks where we go next.</p>
        </>
      )
      break
    case 'submit':
      body = (
        <>
          <h2>Find a song from {countryName}</h2>
          <p className="action-lead">
            {phase.late
              ? 'The deadline has passed, but a late song still counts until the next spin.'
              : `Something you've never heard before.${left ? ` Due in ${left}.` : ''}`}
          </p>
          {song}
        </>
      )
      break
    case 'checked-in':
      body = (
        <>
          <h2>You're checked in</h2>
          <p className="action-lead">Waiting on {listNames(phase.pending.map(name))}.</p>
          {song}
        </>
      )
      break
    case 'present':
      body = (
        <>
          <h2>Time to present</h2>
          <p className="action-lead">
            {phase.faceDown === 1 ? '1 card' : `${phase.faceDown} cards`} to flip below. Anyone can
            flip any card.
          </p>
          {song}
        </>
      )
      break
    case 'rate':
      body = (
        <>
          <h2>Rate {phase.count === 1 ? 'the other song' : `${phase.count} songs`}</h2>
          <p className="action-lead">The stars are on the postcards below.</p>
        </>
      )
      break
  }

  return (
    <div className="action-card" data-phase={phase.kind}>
      {body}
      {reroll}
    </div>
  )
}
