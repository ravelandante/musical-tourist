import { describe, expect, it } from 'vitest'
import { clampZoom, dragged } from './globe'

describe('dragged', () => {
  it('follows the pointer: right brings the west into view, down the north', () => {
    const [lon, lat] = dragged([0, 0], [10, 10], 100)
    expect(lon).toBeCloseTo(-5.73, 2)
    expect(lat).toBeCloseTo(5.73, 2)
  })

  it('turns less for the same drag when the globe is larger', () => {
    expect(dragged([0, 0], [10, 0], 200)[0]).toBeCloseTo(-2.86, 2)
  })

  it('carries on past the date line', () => {
    expect(dragged([-179, 0], [10, 0], 100)[0]).toBeCloseTo(175.27, 2)
    expect(dragged([179, 0], [-10, 0], 100)[0]).toBeCloseTo(-175.27, 2)
  })

  it('stops at the poles', () => {
    expect(dragged([0, 80], [0, 100], 100)[1]).toBe(90)
    expect(dragged([0, -80], [0, -100], 100)[1]).toBe(-90)
  })
})

it('keeps the zoom within its limits', () => {
  expect([0.5, 3, 20].map(clampZoom)).toEqual([1, 3, 8])
})
