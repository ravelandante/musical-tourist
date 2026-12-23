import {
  act,
  configure,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import type { Topology } from 'topojson-specification'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { countries } from '@/data/countries'
import type { Route } from '@/domain'
import raw from '../../public/world-50m.topo.json?raw'
import { WorldMap } from './WorldMap'

const topology = JSON.parse(raw) as Topology

// Every frame redraws the whole world, which is slow on a busy machine: wait longer than usual.
configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 20_000 })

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

  const radius = (container: HTMLElement) =>
    Number(container.querySelector('.map-sea')?.getAttribute('r'))
  const outline = (name: string) => screen.getByRole('button', { name }).getAttribute('d')

  it('zooms with the buttons, within limits', async () => {
    const { container } = renderMap()
    const whole = radius(container)
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    const zoomOut = screen.getByRole('button', { name: 'Zoom out' })

    await userEvent.click(zoomIn)
    expect(radius(container)).toBe(whole * 2)
    for (let i = 0; i < 5; i++) await userEvent.click(zoomIn)
    expect(radius(container)).toBe(whole * 8)
    for (let i = 0; i < 5; i++) await userEvent.click(zoomOut)
    expect(radius(container)).toBe(whole)
  })

  it('zooms with the wheel, without scrolling the page', () => {
    const { container } = renderMap()
    const whole = radius(container)
    const allowed = fireEvent.wheel(container.querySelector('svg')!, { deltaY: -400 })
    expect(allowed).toBe(false)
    expect(radius(container)).toBeCloseTo(whole * 2)
  })

  it('zooms by pinching', () => {
    const { container } = renderMap()
    const whole = radius(container)
    const svg = container.querySelector('svg')!
    fireEvent.pointerDown(svg, { pointerId: 1, clientX: 300, clientY: 300 })
    fireEvent.pointerDown(svg, { pointerId: 2, clientX: 400, clientY: 300 })
    fireEvent.pointerMove(svg, { pointerId: 2, clientX: 500, clientY: 300 })
    expect(radius(container)).toBeCloseTo(whole * 2)
  })

  it('shows the near side only, keeping a button for every place', () => {
    renderMap()
    expect(outline('Chad')).toBeTruthy()
    expect(outline('New Zealand')).toBeNull()
  })

  it('opens on the current place', () => {
    renderMap(null, { current: 'NZ' })
    expect(outline('New Zealand, this round')).toBeTruthy()
    expect(outline('Chad')).toBeNull()
  })

  it('spins by dragging, without selecting the place the drag ends on', () => {
    const { container, onSelect } = renderMap()
    const svg = container.querySelector('svg')!
    const chad = screen.getByRole('button', { name: 'Chad' })
    fireEvent.pointerDown(chad, { pointerId: 1, clientX: 700, clientY: 300 })
    for (const clientX of [400, 100]) fireEvent.pointerMove(svg, { pointerId: 1, clientX })
    // Without a flick at the end, so the globe stays where it's left.
    fireEvent.pointerCancel(svg, { pointerId: 1 })
    fireEvent.click(chad, { detail: 1 })
    expect(outline('New Zealand')).toBeTruthy()
    expect(onSelect).not.toHaveBeenCalled()

    // The next tap counts, even if the finger slips a little.
    fireEvent.pointerDown(chad, { pointerId: 2, clientX: 400, clientY: 300 })
    fireEvent.pointerMove(chad, { pointerId: 2, clientX: 402, clientY: 300 })
    fireEvent.pointerUp(chad, { pointerId: 2 })
    fireEvent.click(chad, { detail: 1 })
    expect(onSelect).toHaveBeenCalledWith('TD')
  })

  it('turns to the place it is asked to face, and again on a new request', async () => {
    const { rerender } = renderMap(null, { facing: { code: 'NZ', ms: 0 } })
    await waitFor(() => expect(outline('New Zealand')).toBeTruthy())
    const again = (code: string) =>
      rerender(
        <WorldMap
          geography={topology}
          selected={null}
          onSelect={() => {}}
          facing={{ code, ms: 0 }}
        />,
      )
    again('TD')
    await waitFor(() => expect(outline('New Zealand')).toBeNull())
    again('NZ')
    await waitFor(() => expect(outline('New Zealand')).toBeTruthy())
  })

  it('jumps rather than turns when motion is reduced', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query }))
    renderMap(null, { facing: { code: 'NZ', ms: 60_000 } })
    await waitFor(() => expect(outline('New Zealand')).toBeTruthy())
    vi.unstubAllGlobals()
  })

  it('brings a place on the far side into view when it is focused by keyboard', async () => {
    renderMap()
    const place = screen.getByRole('button', { name: 'New Zealand' })
    // jsdom doesn't tell keyboard focus apart, so say that this is.
    vi.spyOn(place, 'matches').mockImplementation((selector) => selector === ':focus-visible')
    act(() => place.focus())
    await waitFor(() => expect(outline('New Zealand')).toBeTruthy())
  })

  describe('after a flick', () => {
    // The events carry their own times, 16 ms apart: real ones depend on how fast the map redraws.
    const flick = (svg: Element) => {
      const send = (
        type: 'pointerDown' | 'pointerMove' | 'pointerUp',
        clientX: number,
        ms: number,
      ) => {
        const event = createEvent[type](svg, { pointerId: 1, clientX, clientY: 300 })
        Object.defineProperty(event, 'timeStamp', { value: 1000 + ms })
        fireEvent(svg, event)
      }
      send('pointerDown', 400, 0)
      send('pointerMove', 390, 16)
      send('pointerMove', 370, 32)
      send('pointerMove', 350, 48)
      send('pointerUp', 350, 64)
    }
    // Frames are drawn by hand, 16 ms apart, so a slow machine can't end the glide early.
    let queued = new Map<number, FrameRequestCallback>()
    let ids = 0
    let clock = 0
    beforeEach(() => {
      queued = new Map()
      vi.stubGlobal('requestAnimationFrame', (draw: FrameRequestCallback) => {
        queued.set(++ids, draw)
        return ids
      })
      vi.stubGlobal('cancelAnimationFrame', (id: number) => queued.delete(id))
    })
    afterEach(() => vi.unstubAllGlobals())
    const frames = (count: number) => {
      for (let i = 0; i < count; i++) {
        const due = [...queued.values()]
        queued.clear()
        clock += 16
        act(() => due.forEach((draw) => draw(clock)))
      }
    }

    it('glides on until it is caught, by a tap that selects nothing', () => {
      const { container, onSelect } = renderMap()
      const chad = screen.getByRole('button', { name: 'Chad' })
      flick(container.querySelector('svg')!)
      const released = outline('Chad')
      frames(3)
      expect(outline('Chad')).not.toBe(released)

      fireEvent.pointerDown(chad, { pointerId: 2, clientX: 400, clientY: 300 })
      fireEvent.pointerUp(chad, { pointerId: 2, clientX: 400, clientY: 300 })
      fireEvent.click(chad, { detail: 1 })
      const caught = outline('Chad')
      frames(5)
      expect(outline('Chad')).toBe(caught)
      expect(onSelect).not.toHaveBeenCalled()
    })

    it('stays put when motion is reduced', () => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query }))
      const { container } = renderMap()
      flick(container.querySelector('svg')!)
      const released = outline('Chad')
      frames(5)
      expect(outline('Chad')).toBe(released)
    })
  })

  it('says so when the map file cannot be loaded', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')))
    renderMap(null, { geography: '/missing.json' })
    expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t be loaded')
    vi.unstubAllGlobals()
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
        { code: 'IN', numbers: [3], visited: false, current: true },
      ],
      legs: [
        { from: 'ZA', to: 'FR', current: false },
        { from: 'FR', to: 'IN', current: false },
        { from: 'IN', to: 'ZA', current: true },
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
      expect(container.querySelector('[data-code="IN"].map-stop')).toHaveAttribute(
        'data-visited',
        'false',
      )
    })

    it('hides the stops on the far side', () => {
      const { container } = renderMap(null, { route, current: 'CN' })
      expect(stops(container)).toEqual(['2', '3'])
      expect(container.querySelectorAll('path.map-leg')).toHaveLength(3)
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
