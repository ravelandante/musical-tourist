import { describe, expect, it } from 'vitest'
import { clampZoom, dragged, flick, glided, partWay } from './globe'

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

describe('partWay', () => {
  it('goes from one point to the other', () => {
    expect(partWay([10, 20], [30, -20], 0)).toEqual([10, 20])
    expect(partWay([10, 20], [30, -20], 0.5)).toEqual([20, 0])
    expect(partWay([10, 20], [30, -20], 1)).toEqual([30, -20])
  })

  it('takes the short way over the date line', () => {
    expect(partWay([170, 0], [-170, 0], 0.25)[0]).toBeCloseTo(172.5)
    expect(partWay([170, 0], [-170, 0], 1)[0]).toBeCloseTo(-170)
  })
})

describe('gliding', () => {
  it('ignores a barely moving release, and caps a hard flick without turning it', () => {
    expect(flick([0.01, 0])).toBeNull()
    expect(flick([1, 0.5])).toEqual([1, 0.5])
    const [vx, vy] = flick([30, 40])!
    expect(Math.hypot(vx, vy)).toBeCloseTo(2.5)
    expect(vy / vx).toBeCloseTo(4 / 3)
  })

  it('starts at the speed it was let go at, then slows to a stop', () => {
    expect(glided([1, 0], 0)).toEqual({ by: [0, 0], done: false })
    expect(glided([1, 0], 10).by[0]).toBeCloseTo(9.75, 1)
    const late = glided([1, 0], 2000)
    expect(late.done).toBe(true)
    expect(late.by[0]).toBeCloseTo(200, 0)
  })
})

it('keeps the zoom within its limits', () => {
  expect([0.5, 3, 20].map(clampZoom)).toEqual([1, 3, 8])
})
