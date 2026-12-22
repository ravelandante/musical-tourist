import { useState } from 'react'
import { revealCards, type RevealCard } from '@/domain'
import { flipCard } from '@/firebase/flip'
import type { Round, Submission } from '@/firebase/model'
import { Embed } from './Embed'
import { useFlippedSubmissions } from '@/session/useFlippedSubmissions'
import type { MemberWithId } from '@/session/useMembers'

/** Reveal mode: a face-down card per submitted song, which any member can flip. */
export function RevealPanel({
  uid,
  roundId,
  round,
  memberIds,
  members,
}: {
  uid: string
  roundId: string
  round: Round
  memberIds: string[]
  members: Map<string, MemberWithId> | null
}) {
  const cards = revealCards(memberIds, round.submissionStatus, round.flipped)
  const songs = useFlippedSubmissions(
    roundId,
    cards.filter((c) => c.flipped).map((c) => c.uid),
  )
  if (cards.length === 0) return null

  const flippedCount = cards.filter((c) => c.flipped).length
  return (
    <section aria-labelledby="reveal-heading">
      <h3 id="reveal-heading">
        Reveal: {flippedCount} / {cards.length} flipped
      </h3>
      <ul className="cards">
        {cards.map((card) => (
          <li key={card.uid}>
            <Card
              uid={uid}
              roundId={roundId}
              card={card}
              member={members?.get(card.uid)}
              song={songs.get(card.uid)}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

function Card({
  uid,
  roundId,
  card,
  member,
  song,
}: {
  uid: string
  roundId: string
  card: RevealCard
  member: MemberWithId | undefined
  song: Submission | undefined
}) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = member?.displayName ?? '…'

  async function flip() {
    setBusy(true)
    setError(null)
    try {
      await flipCard(uid, roundId, card.uid)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not flip the card')
      setBusy(false)
    }
  }

  return (
    <article
      className="card"
      data-flipped={card.flipped}
      aria-label={`${name}'s card`}
      style={{ borderColor: member?.colour }}
    >
      <p className="card-owner">
        <span className="dot" style={{ background: member?.colour }} />
        {name}
        {card.late && <span className="state">⏰ late</span>}
      </p>

      {card.flipped ? (
        song ? (
          <SongDetails song={song} />
        ) : (
          <p role="status">Loading…</p>
        )
      ) : confirming ? (
        <div className="confirm">
          <p>Flip {name}&apos;s card? This can&apos;t be undone.</p>
          <button onClick={flip} disabled={busy}>
            {busy ? 'Flipping…' : 'Flip it'}
          </button>{' '}
          <button onClick={() => setConfirming(false)} disabled={busy}>
            Cancel
          </button>
        </div>
      ) : (
        <button onClick={() => setConfirming(true)}>Flip</button>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </article>
  )
}

function SongDetails({ song }: { song: Submission }) {
  return (
    <>
      <p>
        <strong>{song.title}</strong> by {song.artist}
        {song.year !== null && ` (${song.year})`}
      </p>
      <Embed link={song.link} label={`${song.title} by ${song.artist}`} />
      {song.notes && <p className="notes">{song.notes}</p>}
      {song.tags.length > 0 && <p className="note">{song.tags.join(' · ')}</p>}
      {song.foundHow && <p className="note">Found via: {song.foundHow}</p>}
    </>
  )
}
