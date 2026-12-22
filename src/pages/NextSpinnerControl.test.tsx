import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextSpinnerControl } from './NextSpinnerControl'

const setNextSpinner = vi.hoisted(() => vi.fn())
vi.mock('@/firebase/admin', () => ({ setNextSpinner }))

const NAMES: Record<string, string> = { alice: 'Alice', bob: 'Bob', cara: 'Cara' }
const name = (uid: string) => NAMES[uid]

function renderControl(memberIds = ['alice', 'bob', 'cara']) {
  return render(
    <NextSpinnerControl uid="alice" memberIds={memberIds} nextSpinnerId="bob" name={name} />,
  )
}

describe('NextSpinnerControl', () => {
  beforeEach(() => {
    setNextSpinner.mockReset()
    setNextSpinner.mockResolvedValue(undefined)
  })

  it('offers every member but the current next spinner', () => {
    renderControl()
    const options = screen.getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['Alice', 'Cara'])
  })

  it('asks before saving, and saves the chosen member', async () => {
    const user = userEvent.setup()
    renderControl()
    await user.selectOptions(screen.getByLabelText('Spins next instead'), 'cara')
    await user.click(screen.getByRole('button', { name: 'Set next spinner' }))
    expect(setNextSpinner).not.toHaveBeenCalled()
    expect(screen.getByRole('group', { name: 'Confirm next spinner' })).toHaveTextContent(
      'Make Cara the next spinner, instead of Bob?',
    )

    await user.click(screen.getByRole('button', { name: 'Yes, Cara spins next' }))
    expect(setNextSpinner).toHaveBeenCalledWith('alice', 'cara')
  })

  it('can be cancelled', async () => {
    const user = userEvent.setup()
    renderControl()
    await user.click(screen.getByRole('button', { name: 'Set next spinner' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(setNextSpinner).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Set next spinner' })).toBeInTheDocument()
  })

  it('says when the change did not save', async () => {
    setNextSpinner.mockRejectedValue(new Error('denied'))
    const user = userEvent.setup()
    renderControl()
    await user.click(screen.getByRole('button', { name: 'Set next spinner' }))
    await user.click(screen.getByRole('button', { name: 'Yes, Alice spins next' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("That didn't save.")
  })

  it('has nothing to offer a group of one', () => {
    const { container } = render(
      <NextSpinnerControl uid="bob" memberIds={['bob']} nextSpinnerId="bob" name={name} />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
