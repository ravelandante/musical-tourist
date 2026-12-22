import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { stampLook } from '@/domain'
import { Stamp } from './Stamp'
import { nameLines } from './stampLines'

describe('nameLines', () => {
  it('keeps a short name on one line, in capitals', () => {
    expect(nameLines('Peru', 64)).toEqual(['PERU'])
  })

  it('splits a long name at the space nearest the middle', () => {
    expect(nameLines('Bosnia and Herzegovina', 98)).toEqual(['BOSNIA AND', 'HERZEGOVINA'])
    expect(nameLines('Saint Vincent and the Grenadines', 98)).toEqual([
      'SAINT VINCENT AND',
      'THE GRENADINES',
    ])
  })

  it('leaves a long single word alone (it gets squeezed instead)', () => {
    expect(nameLines('Liechtenstein', 64)).toEqual(['LIECHTENSTEIN'])
  })
})

describe('Stamp', () => {
  it('shows the round, country and date, hidden from screen readers', () => {
    const { container } = render(
      <Stamp country="JP" roundNumber={3} date={new Date('2026-12-13T14:00:00Z')} />,
    )
    const svg = container.querySelector('svg.stamp')!
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveTextContent('ROUND 3')
    expect(svg).toHaveTextContent('JAPAN')
    expect(svg).toHaveTextContent('2026')
    const look = stampLook(3)
    expect(svg).toHaveAttribute('data-ink', String(look.ink))
    expect(svg).toHaveAttribute('data-shape', look.shape)
  })

  it('squeezes a long single word to fit', () => {
    const { container } = render(
      <Stamp country="XX-unknown-place" roundNumber={1} date={new Date()} />,
    )
    expect(container.querySelector('.stamp-name')).toHaveAttribute('textLength')
  })
})
