import { useState } from 'react'
import {
  categoryScore,
  DEFAULT_RATING_CATEGORIES,
  ratingOpen,
  ratingsVisible,
  ratingTargets,
  scoresComplete,
  songScore,
  type RatingCategory,
  type Scores,
} from '@/domain'
import { saveRatings } from '@/firebase/rate'
import type { Rating, Round } from '@/firebase/model'
import { useRatings } from '@/session/useRatings'
import type { MemberWithId } from '@/session/useMembers'

interface Props {
  uid: string
  roundId: string
  round: Round
  isCurrentRound: boolean
  memberIds: string[]
  members: Map<string, MemberWithId> | null
  configCategories: RatingCategory[] | undefined
}

/** Rating: opens once every card is flipped; everyone's stars show once all have rated. */
export function RatingPanel(props: Props) {
  const { uid, roundId, round, isCurrentRound, memberIds, members } = props
  const visible = ratingsVisible(round, isCurrentRound)
  const ratings = useRatings(roundId, uid, visible)
  if (!ratingOpen(round)) return null

  const name = (u: string) => members?.get(u)?.displayName ?? '…'
  // Everyone who submitted, in turn order (no one is left out as the rater).
  const submitters = ratingTargets(memberIds, round.submissionStatus, '')
  const waitingOn = submitters.filter((u) => !round.ratedBy[u])
  const ratedCount = submitters.length - waitingOn.length

  return (
    <section aria-labelledby="rating-heading">
      <h3 id="rating-heading">
        Ratings: {ratedCount} / {submitters.length} rated
      </h3>
      {ratings.mine === undefined ? (
        <p role="status">Loading…</p>
      ) : (
        <RatingForm {...props} mine={ratings.mine} name={name} />
      )}
      {visible ? (
        ratings.all && <Results ratings={ratings.all} submitters={submitters} name={name} />
      ) : (
        <p className="note">
          Ratings show once everyone who submitted has rated (or at the next spin). Waiting for{' '}
          {waitingOn.map(name).join(', ')}.
        </p>
      )}
    </section>
  )
}

function RatingForm({
  uid,
  roundId,
  round,
  memberIds,
  configCategories,
  mine,
  name,
}: Props & { mine: Rating | null; name: (uid: string) => string }) {
  const categories = mine?.categoriesSnapshot ?? configCategories ?? DEFAULT_RATING_CATEGORIES
  const targets = ratingTargets(memberIds, round.submissionStatus, uid)
  const [scores, setScores] = useState<Scores>(() => mine?.scores ?? {})
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (targets.length === 0) return <p>There are no other songs to rate.</p>

  // Only the current targets count: a song added late shows up as one still to rate.
  const current: Scores = Object.fromEntries(targets.map((t) => [t, scores[t] ?? {}]))
  const complete = scoresComplete(current, targets, categories)

  function setStar(owner: string, category: string, stars: number) {
    setScores((prev) => ({ ...prev, [owner]: { ...prev[owner], [category]: stars } }))
    setSaved(false)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await saveRatings(roundId, uid, current)
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your ratings')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="rating-form" onSubmit={save}>
      {targets.map((owner) => (
        <fieldset key={owner} className="rating-song">
          <legend>{name(owner)}&apos;s song</legend>
          {categories.map((cat) => (
            <Stars
              key={cat.id}
              label={cat.label}
              group={`${owner}-${cat.id}`}
              value={current[owner][cat.id]}
              onChange={(stars) => setStar(owner, cat.id, stars)}
            />
          ))}
        </fieldset>
      ))}
      <button type="submit" disabled={!complete || busy}>
        {busy ? 'Saving…' : mine ? 'Update ratings' : 'Save ratings'}
      </button>
      {!complete && <p className="note">Give every song a score in every category.</p>}
      {saved && <p role="status">Saved.</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </form>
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

function Results({
  ratings,
  submitters,
  name,
}: {
  ratings: Map<string, Rating>
  submitters: string[]
  name: (uid: string) => string
}) {
  const all = [...ratings.values()]
  return (
    <ul className="rating-results">
      {submitters.map((owner) => {
        const score = songScore(all, owner)
        const raters = [...ratings].filter(([, r]) => r.scores[owner])
        const categories = raters[0]?.[1].categoriesSnapshot ?? []
        return (
          <li key={owner} aria-label={`${name(owner)}'s ratings`}>
            <p>
              <strong>{name(owner)}&apos;s song:</strong>{' '}
              {score === null ? 'no ratings' : `${score.toFixed(1)} ★`}
            </p>
            {score !== null && (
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
                  {raters.length > 1 && (
                    <tr>
                      <th scope="row">Average</th>
                      {categories.map((c) => (
                        <td key={c.id}>{categoryScore(all, owner, c.id)?.toFixed(1) ?? '–'}</td>
                      ))}
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </li>
        )
      })}
    </ul>
  )
}
