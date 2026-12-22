import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import type { Topology } from 'topojson-specification'
import { describe, expect, it, vi } from 'vitest'
import { countries } from '@/data/countries'
import type { Route } from '@/domain'
import raw from '../../public/world-50m.topo.json?raw'
import { WorldMap } from './WorldMap'

const topology = JSON.parse(raw) as Topology

function renderMap(
  selected: string | null = null,
  extra: Partial<ComponentProps<typeof WorldMap>> = {},
) {
  const onSelect = vi.fn()
  const view = render(
    <WorldMap geography={topology} selected={selected} onSelect={onSelect} {...extra} />,
  )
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

  describe('ratings view', () => {
    const scores = new Map([
      ['FR', { score: 4.2, songs: 2, rounds: ['1'] }],
      ['PE', { score: null, songs: 1, rounds: ['2'] }],
      ['VA', { score: 1.5, songs: 1, rounds: ['3'] }],
    ])
    const shape = (container: HTMLElement, code: string) =>
      container.querySelector(`path.map-country[data-code='${code}']`)!

    it('shades rated places by their step, and marks played-but-unrated ones', () => {
      const { container } = renderMap(null, { scores })
      expect(shape(container, 'FR')).toHaveAttribute('data-status', 'rated')
      expect(shape(container, 'FR')).toHaveAttribute('data-step', '5')
      expect(shape(container, 'PE')).toHaveAttribute('data-status', 'unrated')
      expect(shape(container, 'PE')).not.toHaveAttribute('data-step')
      expect(shape(container, 'JP')).toHaveAttribute('data-status', 'unplayed')
    })

    it('shades tiny places through their dot', () => {
      renderMap(null, { scores })
      const dot = screen.getByRole('button', { name: /^Vatican City/ })
      expect(dot).toHaveAttribute('data-status', 'rated')
      expect(dot).toHaveAttribute('data-step', '1')
    })

    it("says the score in each place's name", () => {
      renderMap(null, { scores, current: 'PE' })
      screen.getByRole('button', { name: 'France, 4.2 stars on average' })
      screen.getByRole('button', { name: 'Peru, not rated yet, this round' })
      screen.getByRole('button', { name: 'Japan' })
    })

    it('outlines the current place on top of the others', () => {
      const { container } = renderMap(null, { scores, current: 'PE' })
      const raised = container.querySelectorAll('path.map-raised')
      expect(raised).toHaveLength(1)
      expect(raised[0]).toHaveAttribute('data-current', 'true')
      expect(raised[0]).toHaveAttribute('aria-hidden', 'true')
      expect(shape(container, 'PE')).toHaveAttribute('data-current', 'true')
    })

    it('raises the selected place too', () => {
      const { container } = renderMap('FR', { scores, current: 'PE' })
      expect(container.querySelectorAll('path.map-raised')).toHaveLength(2)
    })

    it('outlines a tiny current place through its dot instead', () => {
      const { container } = renderMap(null, { scores, current: 'VA' })
      expect(container.querySelectorAll('path.map-raised')).toHaveLength(0)
      expect(screen.getByRole('button', { name: /^Vatican City/ })).toHaveAttribute(
        'data-current',
        'true',
      )
    })
  })

  describe('route view', () => {
    const route: Route = {
      places: [
        { code: 'ZA', numbers: [1, 4], visited: true, current: false },
        { code: 'FR', numbers: [2], visited: true, current: false },
        { code: 'JP', numbers: [3], visited: false, current: true },
      ],
      legs: [
        { from: 'ZA', to: 'FR', current: false },
        { from: 'FR', to: 'JP', current: false },
        { from: 'JP', to: 'ZA', current: true },
      ],
    }
    const stops = (container: HTMLElement) =>
      [...container.querySelectorAll('.map-stop')].map((s) => s.textContent)

    it('draws a numbered dot per place and an arc per leg', () => {
      const { container } = renderMap(null, { route })
      expect(container.querySelector('.world-map')).toHaveAttribute('data-view', 'route')
      expect(stops(container)).toEqual(['1 · 4', '2', '3'])
      const legs = container.querySelectorAll('path.map-leg')
      expect(legs).toHaveLength(3)
      expect(legs[2]).toHaveAttribute('data-current', 'true')
      expect(container.querySelector('[data-code="JP"].map-stop')).toHaveAttribute(
        'data-visited',
        'false',
      )
    })

    it('draws only the legs shown so far, and the places they reach', () => {
      const { container } = renderMap(null, { route, legsShown: 1 })
      expect(container.querySelectorAll('path.map-leg')).toHaveLength(1)
      expect(stops(container)).toEqual(['1 · 4', '2'])
    })

    it('starts at the first place', () => {
      const { container } = renderMap(null, { route, legsShown: 0 })
      expect(container.querySelectorAll('path.map-leg')).toHaveLength(0)
      expect(stops(container)).toEqual(['1 · 4'])
    })

    it('selects a place by tapping its dot, keeping the shape as its only button', () => {
      const { container, onSelect } = renderMap(null, { route })
      const dot = container.querySelector('[data-code="FR"].map-stop')!
      expect(dot).toHaveAttribute('aria-hidden', 'true')
      tap(dot)
      expect(onSelect).toHaveBeenCalledWith('FR')
    })

    it('draws no route in the ratings view', () => {
      const { container } = renderMap()
      expect(container.querySelector('.world-map')).toHaveAttribute('data-view', 'ratings')
      expect(container.querySelector('.map-route')).toBeNull()
    })
  })
})
