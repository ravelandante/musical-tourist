import { describe, expect, it } from 'vitest'
import { cleanDisplayName, defaultColour, PALETTE } from '@/domain/profile'

describe('defaultColour', () => {
  it('picks the first colour nobody uses', () => {
    expect(defaultColour('carol', [PALETTE[0], PALETTE[1]])).toBe(PALETTE[2])
  })

  it('picks a stable colour per user when the used colours are unknown', () => {
    expect(defaultColour('carol')).toBe(defaultColour('carol'))
    expect(PALETTE).toContain(defaultColour('carol'))
  })

  it('still picks a palette colour when all are taken', () => {
    expect(PALETTE).toContain(defaultColour('carol', [...PALETTE]))
  })

  it('only uses lowercase hex (the rules require it)', () => {
    for (const c of PALETTE) expect(c).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('cleanDisplayName', () => {
  it('trims the name', () => {
    expect(cleanDisplayName('  Fynn ')).toBe('Fynn')
  })

  it('rejects empty and over-long names', () => {
    expect(cleanDisplayName('   ')).toBeNull()
    expect(cleanDisplayName('x'.repeat(41))).toBeNull()
    expect(cleanDisplayName('x'.repeat(40))).toBe('x'.repeat(40))
  })
})
