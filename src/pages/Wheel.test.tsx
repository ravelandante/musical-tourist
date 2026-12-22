import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SPIN_MS, type WheelSlice } from '@/domain'
import { Wheel } from './Wheel'

const slices: WheelSlice[] = [
  { code: 'KE', continent: 'Africa', greyed: false },
  { code: 'ZA', continent: 'Africa', greyed: true },
  { code: 'JP', continent: 'Asia', greyed: false },
  { code: 'PE', continent: 'South America', greyed: false },
]

function prefersReducedMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce, media: query }))
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Wheel', () => {
  it('draws a slice per country, greyed ones in grey, as a still preview', () => {
    const { container } = render(<Wheel slices={slices} />)
    const drawn = container.querySelectorAll('.wheel-slice')
    expect(drawn).toHaveLength(4)
    expect(drawn[1]).toHaveAttribute('data-greyed', 'true')
    expect(drawn[0]).toHaveAttribute('data-greyed', 'false')
    expect(screen.getByText('4 countries on the wheel')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument()
  })

  it('spins for the full time, then lands on the target', () => {
    prefersReducedMotion(false)
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    const onLanded = vi.fn()
    render(<Wheel slices={slices} target="PE" onLanded={onLanded} />)
    expect(screen.getByRole('button', { name: 'Skip' })).toBeInTheDocument()

    act(() => vi.advanceTimersByTime(SPIN_MS - 500))
    expect(onLanded).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1000))
    expect(onLanded).toHaveBeenCalledOnce()
    expect(screen.getByRole('status')).toHaveTextContent('🇵🇪 Peru!')
    expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument()
  })

  it('can skip straight to the result', async () => {
    prefersReducedMotion(false)
    const onLanded = vi.fn()
    render(<Wheel slices={slices} target="JP" onLanded={onLanded} />)
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(onLanded).toHaveBeenCalledOnce()
    expect(screen.getByRole('status')).toHaveTextContent('🇯🇵 Japan!')
  })

  it('lands without spinning when motion is reduced', () => {
    prefersReducedMotion(true)
    const onLanded = vi.fn()
    const { container } = render(<Wheel slices={slices} target="KE" onLanded={onLanded} />)
    expect(onLanded).toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('🇰🇪 Kenya!')
    expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument()
    expect(container.querySelector('g')?.getAttribute('transform')).toMatch(/^rotate\(/)
  })
})
