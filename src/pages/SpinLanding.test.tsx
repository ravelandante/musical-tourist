import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SpinLanding } from './SpinLanding'

const landing = {
  id: 1,
  kind: 'spin' as const,
  country: 'PE',
  slices: [
    { code: 'PE', continent: 'South America' as const, greyed: false },
    { code: 'MN', continent: 'Asia' as const, greyed: false },
  ],
}

afterEach(() => vi.unstubAllGlobals())

describe('SpinLanding', () => {
  it('offers Done only once the wheel has landed', async () => {
    const onClose = vi.fn()
    render(<SpinLanding landing={landing} onClose={onClose} />)
    expect(screen.getByRole('dialog', { name: 'Spinning…' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Done' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    const done = screen.getByRole('button', { name: 'Done' })
    expect(done).toHaveFocus()
    await userEvent.click(done)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('lands at once with reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    render(<SpinLanding landing={{ ...landing, kind: 'reroll' }} onClose={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'Re-rolling…' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('🇵🇪 Peru!')
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()
  })
})
