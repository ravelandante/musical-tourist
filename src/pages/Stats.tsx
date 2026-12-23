import { useState } from 'react'
import { countries } from '@/data/countries'
import {
  coverage,
  discovery,
  filterRounds,
  headToHead,
  reliability,
  seasonOf,
  topSongs,
  type ScoredSong,
  type StatsFilter,
  type StatsInput,
  type Tally,
} from '@/domain'
import type { Song } from '@/domain'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'
import { useStatsData } from '@/session/useStatsData'
import { countryLabel } from './format'
import type { Members } from './RoundSongs'
import { usePageTitle } from './usePageTitle'

/**
 * A dashboard for a season or all time: a hero row of headline figures, then one card each for
 * the top 5, the leaderboard, coverage, discovery and reliability.
 */
export function Stats() {
  usePageTitle('Stats')
  const { group } = useMember()
  const members = useMembers()
  const data = useStatsData(group.state.currentRoundId)
  const season = seasonOf(new Date(), group.timezone)
  const [filter, setFilter] = useState<StatsFilter>(season)

  return (
    <main id="main" tabIndex={-1} className="page page-stats">
      <h1>Stats</h1>
      <div role="group" aria-label="Period" className="segmented">
        {([season, 'all'] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All time' : f}
          </button>
        ))}
      </div>
      {data === undefined ? (
        <p role="status">Loading…</p>
      ) : (
        <StatsBody
          input={{ ...data, rounds: filterRounds(data.rounds, filter) }}
          filter={filter}
          members={members}
        />
      )}
    </main>
  )
}

function StatsBody({
  input,
  filter,
  members,
}: {
  input: StatsInput
  filter: StatsFilter
  members: Members
}) {
  const { group } = useMember()
  if (input.rounds.length === 0) {
    return <p>{filter === 'all' ? 'No rounds yet.' : 'No rounds this season yet.'}</p>
  }
  const name = (uid: string) => members?.get(uid)?.displayName ?? '…'
  const songLine = (s: {
    song: Song | undefined
    country: string
    number: number
    owner: string
  }) =>
    `${s.song ? `${s.song.title} – ${s.song.artist}` : '…'} · ${countryLabel(s.country)} · round ${s.number} · ${name(s.owner)}`

  const cover = coverage(input.rounds, countries)
  const board = headToHead(input, group.memberIds)
  // A renamed category goes by its current name; one that's been dropped keeps its last.
  const labels = new Map(group.config.ratingCategories?.map((c) => [c.id, c.label]))
  const categories = [
    ...new Map(board.flatMap((m) => m.categories.map((c) => [c.id, labels.get(c.id) ?? c.label]))),
  ]
  const reliable = reliability(input.rounds, group.state.currentRoundId, group.memberIds, (uid) =>
    members?.get(uid)?.joinedAt?.toDate(),
  )
  const found = discovery(input)
  const top = topSongs(input)
  const limit = group.config.rerollsPerSeason
  const continentsVisited = cover.continents.filter((c) => c.done > 0).length
  const songCount = input.rounds.reduce((n, r) => n + Object.keys(r.submissionStatus).length, 0)
  const topTitle = (s: ScoredSong) =>
    `${s.song?.title ?? '…'} · ${countries.find((c) => c.code === s.country)?.flag ?? ''}`.trim()

  return (
    <>
      <dl className="stats-hero" aria-label="Headline figures">
        <div>
          <dt>Places</dt>
          <dd>
            {cover.done} / {cover.total}
          </dd>
        </div>
        <div>
          <dt>Continents</dt>
          <dd>
            {continentsVisited} / {cover.continents.length}
          </dd>
        </div>
        <div>
          <dt>Rounds</dt>
          <dd>{input.rounds.length}</dd>
        </div>
        <div>
          <dt>Songs</dt>
          <dd>{songCount}</dd>
        </div>
        {top[0] && (
          <div className="stats-hero-top">
            <dt>Top song</dt>
            <dd>
              {stars(top[0].score)} <span>{topTitle(top[0])}</span>
            </dd>
          </div>
        )}
      </dl>
      <div className="stats-cards">
        <section className="stats-card" aria-labelledby="stats-top">
          <h2 id="stats-top">Top 5</h2>
          {top.length === 0 ? (
            <p className="note">No rated songs yet.</p>
          ) : (
            <ol>
              {top.map((s) => (
                <li key={`${s.roundId}/${s.owner}`}>
                  <ScoredLine s={s} line={songLine} />
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="stats-card" aria-labelledby="stats-h2h">
          <h2 id="stats-h2h">Head to head</h2>
          <div className="stats-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  <th scope="col">Average</th>
                  {categories.map(([id, label]) => (
                    <th key={id} scope="col">
                      {label}
                    </th>
                  ))}
                  <th scope="col">Wins</th>
                </tr>
              </thead>
              <tbody>
                {board.map((m) => (
                  <tr key={m.uid}>
                    <th scope="row">{name(m.uid)}</th>
                    <td>{stars(m.average)}</td>
                    {categories.map(([id]) => (
                      <td key={id}>
                        {stars(m.categories.find((c) => c.id === id)?.score ?? null)}
                      </td>
                    ))}
                    <td>{m.wins}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>Best picks</h3>
          <ul>
            {board.map((m) => (
              <li key={m.uid}>
                {name(m.uid)}:{' '}
                {m.best ? <ScoredLine s={m.best} line={songLine} /> : 'nothing rated yet'}
              </li>
            ))}
          </ul>
        </section>

        <section className="stats-card" aria-labelledby="stats-coverage">
          <h2 id="stats-coverage">Coverage</h2>
          <p>
            <strong>
              {cover.done} / {cover.total}
            </strong>{' '}
            places
          </p>
          <ul className="stats-bars">
            {cover.continents.map((c) => (
              <Bar key={c.name} tally={c} />
            ))}
          </ul>
          <details>
            <summary>By sub-region</summary>
            <ul className="stats-bars">
              {cover.subregions.map((s) => (
                <Bar key={`${s.continent}/${s.name}`} tally={s} />
              ))}
            </ul>
          </details>
        </section>

        <section className="stats-card" aria-labelledby="stats-discovery">
          <h2 id="stats-discovery">Discovery</h2>
          <h3>Top tags</h3>
          {found.tags.length === 0 ? (
            <p className="note">No tags yet.</p>
          ) : (
            <ul className="stats-tags">
              {found.tags.map((t) => (
                <li key={t.tag}>
                  {t.tag} <span className="note">×{t.count}</span>
                </li>
              ))}
            </ul>
          )}
          <h3>By decade</h3>
          {found.decades.length === 0 ? (
            <p className="note">No release years yet.</p>
          ) : (
            <ul className="stats-bars">
              {found.decades.map((d) => (
                <Bar
                  key={d.decade}
                  tally={{
                    name: `${d.decade}s`,
                    done: d.count,
                    total: Math.max(...found.decades.map((x) => x.count)),
                  }}
                  count
                />
              ))}
            </ul>
          )}
          {found.oldest && found.newest && (
            <dl>
              <dt>Oldest find</dt>
              <dd>
                {found.oldest.song.year}: {songLine(found.oldest)}
              </dd>
              <dt>Newest find</dt>
              <dd>
                {found.newest.song.year}: {songLine(found.newest)}
              </dd>
            </dl>
          )}
        </section>

        <section className="stats-card" aria-labelledby="stats-reliability">
          <h2 id="stats-reliability">Reliability</h2>
          <div className="stats-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  <th scope="col">On time</th>
                  <th scope="col">Late</th>
                  <th scope="col">Missed</th>
                  <th scope="col">Re-rolls</th>
                </tr>
              </thead>
              <tbody>
                {reliable.map((r) => (
                  <tr key={r.uid}>
                    <th scope="row">{name(r.uid)}</th>
                    <td>{r.onTime}</td>
                    <td>{r.late}</td>
                    <td>{r.missed}</td>
                    <td>{filter === 'all' ? r.rerolls : `${r.rerolls}/${limit}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  )
}

const stars = (score: number | null) => (score === null ? '–' : `${score.toFixed(1)} ★`)

function ScoredLine({ s, line }: { s: ScoredSong; line: (s: ScoredSong) => string }) {
  return (
    <>
      <strong>{stars(s.score)}</strong> {line(s)}
    </>
  )
}

/** A labelled progress bar. With `count`, it shows the number alone rather than done / total. */
function Bar({ tally, count = false }: { tally: Tally; count?: boolean }) {
  return (
    <li>
      <span>{tally.name}</span>
      <progress value={tally.done} max={tally.total} aria-label={tally.name} />
      <span>{count ? tally.done : `${tally.done} / ${tally.total}`}</span>
    </li>
  )
}
