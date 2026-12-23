import { type CSSProperties, useEffect, useState } from 'react'
import {
  bestFinds,
  categoryScore,
  DEFAULT_RATING_CATEGORIES,
  flipsOpen,
  ratedCount,
  ratingOpen,
  ratingsVisible,
  ratingTargets,
  revealCards,
  scoresComplete,
  songScore,
  type RatingCategory,
  type RevealCard,
  type Scores,
} from '@/domain'
import { flipCard } from '@/firebase/flip'
import { saveRatings } from '@/firebase/rate'
import type { Rating, Round } from '@/firebase/model'
import { useFlippedSubmissions } from '@/session/useFlippedSubmissions'
import type { MemberWithId } from '@/session/useMembers'
import { useNow } from '@/session/useNow'
import { useRatings } from '@/session/useRatings'
import { FixLink } from './FixLink'
import { formatLocalTime, listNames } from './format'
import { SongDetails } from './SongDetails'

/** How long a face-down postcard waits for the second tap before it settles back. */
export const ARM_MS = 4000

interface Props {
  uid: string
  roundId: string
  round: Round
  memberIds: string[]
  members: Map<string, MemberWithId> | null
  configCategories: RatingCategory[] | undefined
  /** A past round, in the Journal: every card face up with its scores, and no more rating. */
  closed?: boolean
}

/**
 * The current round's songs as postcards: face down until the deadline has passed and someone
 * flips them, then the song.
 * Once every card is face up you rate the others on their postcards, and once the ratings are
 * revealed each postcard shows its scores.
 */
export function Postcards(props: Props) {
  const { uid, roundId, round } = props
  const visible = ratingsVisible(round, !props.closed)
  const ratings = useRatings(roundId, uid, visible)
  if (Object.keys(round.submissionStatus).length === 0) return null
  // The deck keeps your unsaved stars, so it starts afresh only once your saved rating loads.
  return (
    <Deck
      key={ratings.mine === undefined ? 'loading' : 'loaded'}
      {...props}
      mine={ratings.mine}
      all={ratings.all}
      visible={visible}
    />
  )
}

function Deck({
  uid,
  roundId,
  round,
  memberIds,
  members,
  configCategories,
  closed = false,
  mine,
  all,
  visible,
}: Props & { mine: Rating | null | undefined; all: Map<string, Rating> | null; visible: boolean }) {
  // A closed round's songs can all be read, so any card nobody flipped is shown face up too.
  const cards = revealCards(memberIds, round.submissionStatus, round.flipped).map((c) =>
    closed ? { ...c, flipped: true } : c,
  )
  const songs = useFlippedSubmissions(
    roundId,
    cards.filter((c) => c.flipped).map((c) => c.uid),
  )
  const deadline = round.deadline.toDate()
  const now = useNow(deadline.getTime())
  const locked = !closed && !flipsOpen(deadline, now)
  const name = (u: string) => members?.get(u)?.displayName ?? '…'

  const open = !closed && ratingOpen(round)
  const categories = mine?.categoriesSnapshot ?? configCategories ?? DEFAULT_RATING_CATEGORIES
  const targets = ratingTargets(memberIds, round.submissionStatus, uid)
  const [scores, setScores] = useState<Scores>(() => mine?.scores ?? {})
  // Once the ratings are out your stars fold away, unless you never rated or ask to change them.
  const [editing, setEditing] = useState(!mine)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Only the current targets count: a song added late shows up as one still to rate.
  const current: Scores = Object.fromEntries(targets.map((t) => [t, scores[t] ?? {}]))
  const rated = ratedCount(current, targets, categories)
  const complete = scoresComplete(current, targets, categories)
  const rating = open && mine !== undefined && targets.length > 0 && (!visible || editing)

  const allRatings = all ? [...all.values()] : null
  const best = allRatings
    ? bestFinds(
        allRatings,
        cards.map((c) => c.uid),
      )
    : []
  const submitters = ratingTargets(memberIds, round.submissionStatus, '')
  const waitingOn = submitters.filter((u) => !round.ratedBy[u])

  function setStar(owner: string, category: string, stars: number) {
    setScores((prev) => ({ ...prev, [owner]: { ...prev[owner], [category]: stars } }))
    setSaved(false)
  }

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await saveRatings(roundId, uid, current)
      setSaved(true)
      setEditing(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your ratings')
    } finally {
      setBusy(false)
    }
  }

  const flippedCount = cards.filter((c) => c.flipped).length
  const progress = !open
    ? `${flippedCount} / ${cards.length} flipped`
    : `${submitters.length - waitingOn.length} / ${submitters.length} rated`

  return (
    <section className="postcards" aria-labelledby="postcards-heading">
      <h3 id="postcards-heading">{closed ? 'Postcards' : `Postcards · ${progress}`}</h3>
      {locked && cards.some((c) => !c.flipped) && (
        <p className="note">Cards can be flipped from {formatLocalTime(deadline)}.</p>
      )}
      <ul className="cards">
        {cards.map((card) => {
          const song = songs.get(card.uid)
          return (
            <li key={card.uid}>
              <Postcard
                uid={uid}
                roundId={roundId}
                card={card}
                locked={locked}
                member={members?.get(card.uid)}
                best={best.includes(card.uid)}
              >
                {card.flipped &&
                  (song ? <SongDetails song={song} /> : <p role="status">Loading…</p>)}
                {card.uid === uid && song?.flippedAt && (
                  <FixLink uid={uid} roundId={roundId} link={song.link} />
                )}
                {rating && card.uid !== uid && (
                  <fieldset className="rating-song">
                    <legend>Your stars for {name(card.uid)}&apos;s song</legend>
                    {categories.map((cat) => (
                      <Stars
                        key={cat.id}
                        label={cat.label}
                        group={`${card.uid}-${cat.id}`}
                        value={current[card.uid]?.[cat.id]}
                        onChange={(stars) => setStar(card.uid, cat.id, stars)}
                      />
                    ))}
                  </fieldset>
                )}
                {rating && card.uid === uid && <p className="note">Your song</p>}
                {visible && allRatings && <ScoreCard owner={card.uid} ratings={all!} name={name} />}
              </Postcard>
            </li>
          )
        })}
      </ul>

      {open && mine === undefined && <p role="status">Loading…</p>}
      {open && mine !== undefined && targets.length === 0 && (
        <p className="note">There are no other songs to rate.</p>
      )}

      {open && mine !== undefined && targets.length > 0 && (
        <div className="rating-bar" role="region" aria-label="Your ratings">
          {rating ? (
            <>
              <button className="primary" onClick={save} disabled={!complete || busy}>
                {busy
                  ? 'Saving…'
                  : `${mine ? 'Update ratings' : 'Save ratings'} · ${rated} of ${targets.length}`}
              </button>
              {visible && mine && (
                <button
                  onClick={() => {
                    setScores(mine.scores)
                    setEditing(false)
                  }}
                  disabled={busy}
                >
                  Cancel
                </button>
              )}
            </>
          ) : (
            <button onClick={() => setEditing(true)}>Change your ratings</button>
          )}
          {saved && <p role="status">Saved.</p>}
          {!visible && mine && waitingOn.length > 0 && (
            <p className="note">
              Scores show once everyone has rated. Waiting for {listNames(waitingOn.map(name))}.
            </p>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  )
}

function Postcard({
  uid,
  roundId,
  card,
  locked,
  member,
  best,
  children,
}: {
  uid: string
  roundId: string
  card: RevealCard
  /** The deadline hasn't passed, so a face-down card can't be flipped yet. */
  locked: boolean
  member: MemberWithId | undefined
  best: boolean
  children: React.ReactNode
}) {
  const name = member?.displayName ?? '…'
  // Turn the card over on screen only when it flips while you watch, not on every load.
  const [wasFlipped, setWasFlipped] = useState(card.flipped)
  const [turning, setTurning] = useState(false)
  if (card.flipped !== wasFlipped) {
    setWasFlipped(card.flipped)
    setTurning(card.flipped)
  }

  return (
    <article
      className="card"
      data-flipped={card.flipped}
      data-turning={turning || undefined}
      aria-label={`${name}'s postcard`}
      style={{ '--member': member?.colour } as CSSProperties}
    >
      {card.late && <span className="late-sticker">Late · par avion</span>}
      {best && <span className="best-find">Best find</span>}
      {card.flipped ? (
        <>
          <p className="card-owner">
            <span className="dot" />
            {name}
          </p>
          {children}
        </>
      ) : locked ? (
        <div className="card-back" data-locked>
          <p className="card-owner">
            <span className="dot" />
            {name}
          </p>
          <span className="card-hint">Checked in</span>
        </div>
      ) : (
        <FlipButton uid={uid} roundId={roundId} owner={card.uid} name={name} />
      )}
    </article>
  )
}

/** The face-down side: tap once to arm it, again to flip it for everyone. */
function FlipButton({
  uid,
  roundId,
  owner,
  name,
}: {
  uid: string
  roundId: string
  owner: string
  name: string
}) {
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!armed || busy) return
    const t = setTimeout(() => setArmed(false), ARM_MS)
    return () => clearTimeout(t)
  }, [armed, busy])

  async function tap() {
    if (!armed) {
      setArmed(true)
      setError(null)
      return
    }
    setBusy(true)
    try {
      await flipCard(uid, roundId, owner)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not flip the card')
      setArmed(false)
      setBusy(false)
    }
  }

  return (
    <>
      <button
        className="card-back"
        data-armed={armed || undefined}
        onClick={tap}
        onBlur={() => !busy && setArmed(false)}
        disabled={busy}
        aria-label={armed ? `Tap again to flip ${name}'s postcard` : `Flip ${name}'s postcard`}
      >
        <span className="card-owner">
          <span className="dot" />
          {name}
        </span>
        <span className="card-hint" aria-hidden="true">
          {busy ? 'Flipping…' : armed ? 'Tap again to flip' : 'Tap to flip'}
        </span>
      </button>
      {armed && !busy && (
        <p className="visually-hidden" role="status">
          Tap again to flip {name}&apos;s postcard for everyone.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  )
}

function Stars({
  label,
  group,
  value,
  onChange,
}: {
  label: string
  group: string
  value: number | undefined
  onChange: (stars: number) => void
}) {
  return (
    <fieldset className="stars">
      <legend>{label}</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} data-on={value !== undefined && n <= value}>
          <input
            type="radio"
            name={group}
            value={n}
            checked={value === n}
            onChange={() => onChange(n)}
            aria-label={`${label}: ${n} star${n === 1 ? '' : 's'}`}
          />
          ★
        </label>
      ))}
    </fieldset>
  )
}

/** A song's score, its category averages, and who gave what. */
function ScoreCard({
  owner,
  ratings,
  name,
}: {
  owner: string
  ratings: Map<string, Rating>
  name: (uid: string) => string
}) {
  const all = [...ratings.values()]
  const score = songScore(all, owner)
  if (score === null) return <p className="note">No ratings</p>
  const raters = [...ratings].filter(([, r]) => r.scores[owner])
  const categories = raters[0][1].categoriesSnapshot

  return (
    <div className="postcard-scores">
      <p className="scores">
        <strong>{score.toFixed(1)} ★</strong>
        {categories.map((c) => {
          const s = categoryScore(all, owner, c.id)
          return (
            s !== null && (
              <span key={c.id}>
                {' · '}
                {c.label} {s.toFixed(1)}
              </span>
            )
          )
        })}
      </p>
      <details>
        <summary>Who gave what</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">From</th>
              {categories.map((c) => (
                <th key={c.id} scope="col">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {raters.map(([rater, r]) => (
              <tr key={rater}>
                <th scope="row">{name(rater)}</th>
                {categories.map((c) => (
                  <td key={c.id}>{r.scores[owner][c.id] ?? '–'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}
