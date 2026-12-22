import { describe, expect, it } from 'vitest'
import { STAMP_INKS, STAMP_SHAPES, stampLook } from '@/domain/stamp'

const rounds = Array.from({ length: 200 }, (_, i) => i + 1)

describe('stampLook', () => {
  it('is the same every time for a round', () => {
    expect(stampLook(7)).toEqual(stampLook(7))
  })

  it('stays within the inks, shapes and a ±8° tilt', () => {
    for (const n of rounds) {
      const look = stampLook(n)
      expect(look.ink).toBeGreaterThanOrEqual(0)
      expect(look.ink).toBeLessThan(STAMP_INKS)
      expect(STAMP_SHAPES).toContain(look.shape)
      expect(Math.abs(look.tilt)).toBeLessThanOrEqual(8)
    }
  })

  it('uses every ink and shape, and varies the tilt', () => {
    const looks = rounds.map(stampLook)
    expect(new Set(looks.map((l) => l.ink)).size).toBe(STAMP_INKS)
    expect(new Set(looks.map((l) => l.shape)).size).toBe(STAMP_SHAPES.length)
    expect(new Set(looks.map((l) => l.tilt)).size).toBeGreaterThan(10)
  })

  it('changes from one round to the next more often than not', () => {
    const same = rounds.slice(1).filter((n) => {
      const a = stampLook(n - 1)
      const b = stampLook(n)
      return a.ink === b.ink && a.shape === b.shape
    })
    expect(same.length).toBeLessThan(rounds.length / 4)
  })
})
