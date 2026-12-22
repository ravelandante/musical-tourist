import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@/domain'
import type { Group } from '@/firebase/model'
import { SpinPanel } from './SpinPanel'

const spin = vi.hoisted(() => vi.fn())
const onSpun = vi.fn()
vi.mock('@/firebase/spin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/firebase/spin')>()),
  spin,
}))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useMemberSeason', () => ({ useMemberSeason: () => null }))

const group: Group = {
  name: 'Test',
  timezone: 'Africa/Johannesburg',
  memberIds: ['alice', 'bob'],
  config: DEFAULT_CONFIG,
  state: { currentRoundId: null, nextSpinnerId: 'alice', cycle: 1, playedThisCycle: [] },
}

const THIS_SUNDAY = new Date('2027-01-10T14:00:00Z')
const SUNDAY_AFTER = new Date('2027-01-17T14:00:00Z')

describe('SpinPanel', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('pre-selects this Sunday when it is at least 3 days away', async () => {
    vi.setSystemTime(new Date('2027-01-06T10:00:00Z')) // Wednesday
    render(<SpinPanel uid="alice" group={group} onSpun={onSpun} />)
    const [first, second] = screen.getAllByRole('radio')
    expect(first).toBeChecked()
    expect(second).not.toBeChecked()

    await userEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(spin).toHaveBeenCalledWith('alice', THIS_SUNDAY)
  })

  it('pre-selects the Sunday after when this Sunday is too close', () => {
    vi.setSystemTime(new Date('2027-01-08T10:00:00Z')) // Friday
    render(<SpinPanel uid="alice" group={group} onSpun={onSpun} />)
    expect(screen.getAllByRole('radio')[1]).toBeChecked()
  })

  it('spins with the chosen deadline', async () => {
    vi.setSystemTime(new Date('2027-01-06T10:00:00Z'))
    render(<SpinPanel uid="alice" group={group} onSpun={onSpun} />)
    await userEvent.click(screen.getAllByRole('radio')[1])
    await userEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(spin).toHaveBeenCalledWith('alice', SUNDAY_AFTER)
  })

  it('hands the saved result over for the wheel to land on', async () => {
    vi.setSystemTime(new Date('2027-01-06T10:00:00Z'))
    const result = { roundId: '1', country: 'PE', slices: [] }
    spin.mockResolvedValueOnce(result)
    render(<SpinPanel uid="alice" group={group} onSpun={onSpun} />)
    expect(screen.getByRole('img', { name: 'Spin wheel' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(onSpun).toHaveBeenCalledWith(result)
  })

  it('shows an error if the spin fails', async () => {
    spin.mockRejectedValueOnce(new Error('denied'))
    render(<SpinPanel uid="alice" group={group} onSpun={onSpun} />)
    await userEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The spin failed')
  })
})
