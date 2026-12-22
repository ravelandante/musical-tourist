import { describe, expect, it } from 'vitest'
import {
  countryScores,
  routeOf,
  roundsIn,
  scoreStep,
  stepRange,
  SCORE_STEPS,
  type MapRound,
} from './map'
import type { Rating } from './rating'

const round = (country: string, ...owners: string[]): MapRound => ({
  country,
  submissionStatus: Object.fromEntries(owners.map((o) => [o, { late: false }])),
})
const rating = (scores: Rating['scores']): Rating => ({ scores, categoriesSnapshot: [] })

describe('countryScores', () => {
  it("averages a round's songs", () => {
    const scores = countryScores(
      [['1', round('ZA', 'alice', 'bob')]],
      new Map([
        ['1', [rating({ bob: { vibe: 4, replay: 2 } }), rating({ alice: { vibe: 5, replay: 5 } })]],
      ]),
    )
    // bob's song 3, alice's 5.
    expect(scores.get('ZA')).toEqual({ score: 4, songs: 2, rounds: ['1'] })
  })

  it('pools every song when a place comes round again in a later cycle', () => {
    const scores = countryScores(
      [
        ['1', round('ZA', 'alice', 'bob')],
        ['40', round('ZA', 'alice')],
      ],
      new Map([
        ['1', [rating({ bob: { vibe: 2 } }), rating({ alice: { vibe: 2 } })]],
        ['40', [rating({ alice: { vibe: 5 } })]],
      ]),
    )
    expect(scores.get('ZA')).toEqual({ score: 3, songs: 3, rounds: ['1', '40'] })
  })

  it('leaves out rounds with no songs', () => {
    const scores = countryScores([['1', round('PE')]], new Map())
    expect(scores.has('PE')).toBe(false)
  })

  it('marks a place played but unrated while no ratings can be seen', () => {
    const scores = countryScores([['1', round('PE', 'alice', 'bob')]], new Map())
    expect(scores.get('PE')).toEqual({ score: null, songs: 2, rounds: ['1'] })
  })

  it('averages only the songs that were rated', () => {
    const scores = countryScores(
      [['1', round('FR', 'alice', 'bob')]],
      new Map([['1', [rating({ bob: { vibe: 4 } })]]]),
    )
    expect(scores.get('FR')?.score).toBe(4)
  })

  it('keeps places apart', () => {
    const scores = countryScores(
      [
        ['1', round('FR', 'alice')],
        ['2', round('JP', 'alice')],
      ],
      new Map([
        ['1', [rating({ alice: { vibe: 1 } })]],
        ['2', [rating({ alice: { vibe: 5 } })]],
      ]),
    )
    expect(scores.get('FR')?.score).toBe(1)
    expect(scores.get('JP')?.score).toBe(5)
  })
})

describe('scoreStep', () => {
  it('splits 1 to 5 into equal bands', () => {
    expect(scoreStep(1)).toBe(1)
    expect(scoreStep(1.79)).toBe(1)
    expect(scoreStep(1.8)).toBe(2)
    expect(scoreStep(3)).toBe(3)
    expect(scoreStep(4.2)).toBe(5)
    expect(scoreStep(5)).toBe(5)
  })

  it('matches the legend ranges', () => {
    for (let step = 1; step <= SCORE_STEPS; step++) {
      const [lo, hi] = stepRange(step)
      expect(scoreStep(lo + 0.01)).toBe(step)
      expect(scoreStep(hi - 0.01)).toBe(step)
    }
    expect(stepRange(1)[0]).toBe(1)
    expect(stepRange(SCORE_STEPS)[1]).toBe(5)
  })
})

describe('roundsIn', () => {
  const rounds: [string, MapRound][] = [
    ['1', round('ZA', 'alice')],
    ['2', round('FR', 'alice')],
    ['40', round('ZA')],
    ['41', round('ZA', 'bob')],
  ]

  it("lists a place's finished rounds newest first, keeping the current one apart", () => {
    const { past, current } = roundsIn(rounds, 'ZA', '41')
    expect(past.map(([id]) => id)).toEqual(['40', '1'])
    expect(current).toBe(true)
  })

  it('keeps rounds with no songs', () => {
    expect(roundsIn(rounds, 'ZA', '2').past.map(([id]) => id)).toEqual(['41', '40', '1'])
  })

  it('finds nothing for an unvisited place', () => {
    expect(roundsIn(rounds, 'JP', '41')).toEqual({ past: [], current: false })
  })

  it('handles no current round', () => {
    expect(roundsIn(rounds, 'FR', null)).toEqual({ past: [rounds[1]], current: false })
  })
})

describe('routeOf', () => {
  const numbered = (n: number, country: string, ...owners: string[]) =>
    [String(n), { ...round(country, ...owners), number: n }] as [
      string,
      MapRound & { number: number },
    ]

  it('joins places in round order', () => {
    const route = routeOf(
      [numbered(1, 'FR', 'a'), numbered(2, 'JP', 'a'), numbered(3, 'PE', 'a')],
      null,
    )
    expect(route.places.map((p) => [p.code, p.numbers])).toEqual([
      ['FR', [1]],
      ['JP', [2]],
      ['PE', [3]],
    ])
    expect(route.legs).toEqual([
      { from: 'FR', to: 'JP', current: false },
      { from: 'JP', to: 'PE', current: false },
    ])
  })

  it('skips finished rounds with no songs', () => {
    const route = routeOf([numbered(1, 'FR', 'a'), numbered(2, 'JP'), numbered(3, 'PE', 'a')], '4')
    expect(route.places.map((p) => p.code)).toEqual(['FR', 'PE'])
    expect(route.legs).toEqual([{ from: 'FR', to: 'PE', current: false }])
  })

  it('ends at the current round, songs or not', () => {
    const route = routeOf([numbered(1, 'FR', 'a'), numbered(2, 'JP')], '2')
    expect(route.places[1]).toEqual({ code: 'JP', numbers: [2], visited: false, current: true })
    expect(route.legs).toEqual([{ from: 'FR', to: 'JP', current: true }])
  })

  it('puts every visit to a place on one dot, and goes there and back', () => {
    const route = routeOf(
      [numbered(3, 'ZA', 'a'), numbered(4, 'FR', 'a'), numbered(41, 'ZA', 'a')],
      '41',
    )
    expect(route.places).toEqual([
      { code: 'ZA', numbers: [3, 41], visited: true, current: true },
      { code: 'FR', numbers: [4], visited: true, current: false },
    ])
    expect(route.legs.map((l) => `${l.from}-${l.to}`)).toEqual(['ZA-FR', 'FR-ZA'])
  })

  it('draws no leg between back-to-back rounds in one place', () => {
    const route = routeOf([numbered(1, 'ZA', 'a'), numbered(2, 'ZA', 'a')], null)
    expect(route.places).toEqual([{ code: 'ZA', numbers: [1, 2], visited: true, current: false }])
    expect(route.legs).toEqual([])
  })

  it('is empty before the first spin', () => {
    expect(routeOf([], null)).toEqual({ places: [], legs: [] })
  })
})
