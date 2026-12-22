import { describe, expect, it } from 'vitest'
import type { Country } from '@/data/country'
import type { Rating, RatingCategory } from './rating'
import {
  coverage,
  discovery,
  filterRounds,
  headToHead,
  reliability,
  roundWinners,
  songKey,
  topSongs,
  type StatsInput,
  type StatsRound,
} from './stats'
import type { Song } from './submission'

const VIBE = { id: 'vibe', label: 'Vibe' }
const PLACE = { id: 'place', label: 'Sense of place' }

function round(
  number: number,
  country: string,
  owners: string[] = [],
  overrides: Partial<StatsRound> = {},
): StatsRound {
  return {
    id: String(number),
    number,
    season: 2027,
    country,
    spinnerId: 'alice',
    spunAt: new Date(`2027-01-${String(number).padStart(2, '0')}T16:00:00Z`),
    rerolls: [],
    submissionStatus: Object.fromEntries(owners.map((o) => [o, { late: false }])),
    ...overrides,
  }
}

const rating = (
  scores: Rating['scores'],
  categoriesSnapshot: RatingCategory[] = [VIBE, PLACE],
): Rating => ({ scores, categoriesSnapshot })

const song = (title: string, overrides: Partial<Song> = {}): Song => ({
  link: 'https://example.com',
  title,
  artist: 'Someone',
  notes: '',
  tags: [],
  year: null,
  foundHow: '',
  ...overrides,
})

function input(
  rounds: StatsRound[],
  ratings: [string, Rating[]][] = [],
  songs: [string, string, Song][] = [],
): StatsInput {
  return {
    rounds,
    ratingsByRound: new Map(ratings),
    songs: new Map(songs.map(([r, o, s]) => [songKey(r, o), s])),
  }
}

const country = (code: string, continent: Country['continent'], subregion: string): Country => ({
  code,
  name: code,
  flag: '',
  continent,
  subregion,
  label: [0, 0],
  tiny: false,
  shapes: [],
})

describe('filterRounds', () => {
  const rounds = [round(1, 'FR', [], { season: 2027 }), round(2, 'JP', [], { season: 2028 })]

  it('keeps one season', () => {
    expect(filterRounds(rounds, 2028).map((r) => r.id)).toEqual(['2'])
  })

  it('keeps every round for all time', () => {
    expect(filterRounds(rounds, 'all')).toHaveLength(2)
  })
})

describe('coverage', () => {
  const all = [
    country('FR', 'Europe', 'Western Europe'),
    country('DE', 'Europe', 'Western Europe'),
    country('IT', 'Europe', 'Southern Europe'),
    country('JP', 'Asia', 'Eastern Asia'),
  ]

  it('counts places with songs, overall, by continent and by sub-region', () => {
    const c = coverage([round(1, 'FR', ['alice']), round(2, 'JP', ['bob'])], all)
    expect(c.done).toBe(2)
    expect(c.total).toBe(4)
    expect(c.continents).toEqual([
      { name: 'Europe', done: 1, total: 3 },
      { name: 'Asia', done: 1, total: 1 },
    ])
    expect(c.subregions).toEqual([
      { name: 'Southern Europe', continent: 'Europe', done: 0, total: 1 },
      { name: 'Western Europe', continent: 'Europe', done: 1, total: 2 },
      { name: 'Eastern Asia', continent: 'Asia', done: 1, total: 1 },
    ])
  })

  it("doesn't count a round nobody submitted to", () => {
    expect(coverage([round(1, 'FR')], all).done).toBe(0)
  })

  it('counts a place played twice once', () => {
    expect(coverage([round(1, 'FR', ['alice']), round(2, 'FR', ['bob'])], all).done).toBe(1)
  })
})

describe('roundWinners', () => {
  it('gives the round to the best song', () => {
    const w = roundWinners(
      input(
        [round(1, 'FR', ['alice', 'bob'])],
        [['1', [rating({ bob: { vibe: 3 } }), rating({ alice: { vibe: 5 } })]]],
      ),
    )
    expect(w.get('1')).toEqual(['alice'])
  })

  it('shares a tie', () => {
    const w = roundWinners(
      input(
        [round(1, 'FR', ['alice', 'bob'])],
        [['1', [rating({ bob: { vibe: 4 } }), rating({ alice: { vibe: 4 } })]]],
      ),
    )
    expect(w.get('1')).toEqual(['alice', 'bob'])
  })

  it('has no winner with only one rated song', () => {
    const w = roundWinners(
      input([round(1, 'FR', ['alice', 'bob'])], [['1', [rating({ alice: { vibe: 5 } })]]]),
    )
    expect(w.has('1')).toBe(false)
  })
})

describe('headToHead', () => {
  const rounds = [round(1, 'FR', ['alice', 'bob']), round(2, 'JP', ['alice', 'bob'])]
  const ratings: [string, Rating[]][] = [
    [
      '1',
      [
        rating({ alice: { vibe: 5, place: 3 } }, [VIBE, PLACE]),
        rating({ bob: { vibe: 2, place: 2 } }, [VIBE, PLACE]),
      ],
    ],
    [
      '2',
      [
        // Renamed since: the old songs keep the old label, new ones bring theirs.
        rating({ alice: { vibe: 3 } }, [{ id: 'vibe', label: 'Feel' }]),
        rating({ bob: { vibe: 5 } }, [{ id: 'vibe', label: 'Feel' }]),
      ],
    ],
  ]
  const songs: [string, string, Song][] = [['1', 'alice', song('Best')]]

  it('averages what each member received, overall and per category', () => {
    const [alice, bob] = headToHead(input(rounds, ratings, songs), ['alice', 'bob'])
    expect(alice.uid).toBe('alice')
    expect(alice.rated).toBe(2)
    expect(alice.average).toBe(3.5) // 4 and 3
    expect(alice.categories).toEqual([
      { id: 'vibe', label: 'Vibe', score: 4 },
      { id: 'place', label: 'Sense of place', score: 3 },
    ])
    expect(bob.average).toBe(3.5) // 2 and 5
  })

  it('counts wins and finds the best pick', () => {
    const [alice, bob] = headToHead(input(rounds, ratings, songs), ['alice', 'bob'])
    expect(alice.wins).toBe(1)
    expect(bob.wins).toBe(1)
    expect(alice.best).toMatchObject({ roundId: '1', score: 4, song: { title: 'Best' } })
    expect(bob.best).toMatchObject({ roundId: '2', score: 5, song: undefined })
  })

  it('shows a member with nothing rated', () => {
    const [, , cara] = headToHead(input(rounds, ratings), ['alice', 'bob', 'cara'])
    expect(cara).toEqual({
      uid: 'cara',
      rated: 0,
      average: null,
      categories: [],
      wins: 0,
      best: null,
    })
  })

  it('keeps someone who has left, after the members', () => {
    const rows = headToHead(input(rounds, ratings), ['bob'])
    expect(rows.map((r) => r.uid)).toEqual(['bob', 'alice'])
  })
})

describe('topSongs', () => {
  it('ranks the best songs, the earlier round first on a tie', () => {
    const top = topSongs(
      input(
        [round(1, 'FR', ['alice', 'bob']), round(2, 'JP', ['alice', 'bob'])],
        [
          ['1', [rating({ bob: { vibe: 4 } }), rating({ alice: { vibe: 2 } })]],
          ['2', [rating({ bob: { vibe: 5 } }), rating({ alice: { vibe: 4 } })]],
        ],
      ),
      3,
    )
    expect(top.map((s) => [s.roundId, s.owner, s.score])).toEqual([
      ['2', 'bob', 5],
      ['1', 'bob', 4],
      ['2', 'alice', 4],
    ])
  })

  it('leaves out unrated songs', () => {
    expect(topSongs(input([round(1, 'FR', ['alice'])]))).toEqual([])
  })
})

describe('reliability', () => {
  const joined = new Map([
    ['alice', new Date('2026-12-01')],
    ['bob', new Date('2026-12-01')],
    ['cara', new Date('2027-01-02')],
  ])
  const joinedAt = (uid: string) => joined.get(uid)

  it('counts on time, late and missed over closed rounds', () => {
    const rounds = [
      round(1, 'FR', ['alice'], {
        submissionStatus: { alice: { late: false }, bob: { late: true } },
      }),
      round(3, 'JP', ['alice', 'cara']),
      round(4, 'PE'),
    ]
    const rows = reliability(rounds, '4', ['alice', 'bob', 'cara'], joinedAt)
    expect(rows).toEqual([
      { uid: 'alice', onTime: 2, late: 0, missed: 0, rerolls: 0 },
      { uid: 'bob', onTime: 0, late: 1, missed: 1, rerolls: 0 },
      // Joined after round 1's spin, so couldn't miss it.
      { uid: 'cara', onTime: 1, late: 0, missed: 0, rerolls: 0 },
    ])
  })

  it("counts the spinner's re-rolls, the open round's included", () => {
    const rounds = [
      round(1, 'FR', [], { spinnerId: 'bob', rerolls: ['DE', 'IT'] }),
      round(2, 'JP', [], { spinnerId: 'bob', rerolls: ['CN'] }),
    ]
    const rows = reliability(rounds, '2', ['alice', 'bob'], joinedAt)
    expect(rows.find((r) => r.uid === 'bob')?.rerolls).toBe(3)
  })
})

describe('discovery', () => {
  const rounds = [round(1, 'FR', ['alice', 'bob']), round(2, 'JP', ['alice', 'bob'])]
  const songs: [string, string, Song][] = [
    ['1', 'alice', song('A', { tags: ['Jazz', 'chanson'], year: 1965 })],
    ['1', 'bob', song('B', { tags: ['jazz '], year: 1969 })],
    ['2', 'alice', song('C', { tags: ['City Pop', 'jazz', 'Jazz'], year: 1982 })],
    // Round 2's bob hasn't loaded.
  ]

  it('counts tags without case, once per song, most used first', () => {
    expect(discovery(input(rounds, [], songs)).tags).toEqual([
      { tag: 'jazz', count: 3 },
      { tag: 'chanson', count: 1 },
      { tag: 'city pop', count: 1 },
    ])
  })

  it('caps the tag list', () => {
    expect(discovery(input(rounds, [], songs), 1).tags).toHaveLength(1)
  })

  it('counts songs by decade', () => {
    expect(discovery(input(rounds, [], songs)).decades).toEqual([
      { decade: 1960, count: 2 },
      { decade: 1980, count: 1 },
    ])
  })

  it('finds the oldest and newest', () => {
    const d = discovery(input(rounds, [], songs))
    expect(d.oldest?.song.title).toBe('A')
    expect(d.newest).toMatchObject({ roundId: '2', owner: 'alice', song: { title: 'C' } })
  })

  it('has no oldest or newest without years', () => {
    const d = discovery(input(rounds, [], [['1', 'alice', song('A')]]))
    expect(d.oldest).toBeNull()
    expect(d.newest).toBeNull()
    expect(d.decades).toEqual([])
  })
})
