import type { ReactNode } from 'react'
import type { HomePhase } from '@/domain'
import { listNames } from './format'
import { NextSpin } from './NextSpin'

/**
 * The one thing the page asks of you right now. Your song comes in as a slot, so the
 * card only decides the words around it.
 * Give it `key={phase.kind}` so it fades in afresh whenever the phase changes.
 */
export function ActionCard({
  phase,
  countryName,
  name,
  song,
}: {
  phase: HomePhase
  /** The current round's country, flag included. */
  countryName?: string
  name: (uid: string) => string
  /** Your song: the form or what you sent. Always shown when submitting or checked in; while
   *  presenting, only when passed (an edit before your card is flipped). */
  song: ReactNode
}) {
  let body: ReactNode
  switch (phase.kind) {
    case 'spin':
      body = <NextSpin />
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
              : "Something you've never heard before."}
          </p>
          {song}
        </>
      )
      break
    case 'checked-in':
      body = (
        <>
          <h2>You're checked in</h2>
          <p className="action-lead">
            {phase.pending.length > 0
              ? `Waiting on ${listNames(phase.pending.map(name))}.`
              : "Everyone's in. Cards can be flipped after the deadline."}
          </p>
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
    </div>
  )
}
