import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Topology } from 'topojson-specification'
import { describe, expect, it, vi } from 'vitest'
import { countries } from '@/data/countries'
import raw from '../../public/world-50m.topo.json?raw'
import { WorldMap } from './WorldMap'

const topology = JSON.parse(raw) as Topology

function renderMap(selected: string | null = null) {
  const onSelect = vi.fn()
  const view = render(<WorldMap geography={topology} selected={selected} onSelect={onSelect} />)
  return { ...view, onSelect }
}

// user-event's mousedown has no `view`, which d3-zoom's drag handling needs; a plain click is enough.
const tap = (el: Element) => fireEvent.click(el)

describe('WorldMap', () => {
  it('draws one shape per place and a dot for each tiny one', () => {
    const { container } = renderMap()
    const tiny = countries.filter((c) => c.tiny)
    expect(container.querySelectorAll('path.map-country')).toHaveLength(countries.length)
    expect(container.querySelectorAll('.map-dot')).toHaveLength(tiny.length)
    expect(tiny.length).toBeGreaterThan(0)
  })

  it('makes every place tappable exactly once, by name', () => {
    renderMap()
    const buttons = screen.getAllByRole('button').filter((b) => b.tagName !== 'BUTTON')
    expect(buttons.map((b) => b.getAttribute('aria-label')).sort()).toEqual(
      countries.map((c) => c.name).sort(),
    )
  })

  it('selects a place by tapping its shape', () => {
    const { onSelect } = renderMap()
    tap(screen.getByRole('button', { name: 'South Africa' }))
    expect(onSelect).toHaveBeenCalledWith('ZA')
  })

  it('selects a tiny place by tapping its dot', () => {
    const { onSelect } = renderMap()
    const dot = screen.getByRole('button', { name: 'Vatican City' })
    expect(dot).toHaveClass('map-dot')
    tap(dot)
    expect(onSelect).toHaveBeenCalledWith('VA')
  })

  it('selects with the keyboard', async () => {
    const { onSelect } = renderMap()
    screen.getByRole('button', { name: 'France' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledWith('FR')
  })

  it('marks the selected place', () => {
    renderMap('FR')
    expect(screen.getByRole('button', { name: 'France' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Spain' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('zooms with the buttons, within limits', async () => {
    const { container } = renderMap()
    const scale = () =>
      container.querySelector('.rsm-zoomable-group')?.getAttribute('transform') ?? ''
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    const zoomOut = screen.getByRole('button', { name: 'Zoom out' })

    await userEvent.click(zoomIn)
    expect(scale()).toMatch(/scale\(2\)/)
    for (let i = 0; i < 5; i++) await userEvent.click(zoomIn)
    expect(scale()).toMatch(/scale\(8\)/)
    await userEvent.click(screen.getByRole('button', { name: 'Reset' }))
    await userEvent.click(zoomOut)
    expect(scale()).toMatch(/scale\(1\)/)
  })

  it('keeps dots the same size on screen as the map zooms', async () => {
    const { container } = renderMap()
    const radius = () => container.querySelector('.map-dot-mark')?.getAttribute('r')
    expect(radius()).toBe('3')
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(radius()).toBe('1.5')
  })
})
