import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FixLink } from './FixLink'

const fixLink = vi.hoisted(() => vi.fn())
vi.mock('@/firebase/submit', () => ({ fixLink, SubmitError: class extends Error {} }))

const OLD = 'https://youtu.be/abc'
const field = () => screen.getByRole('textbox', { name: 'New link' })
const openButton = () => screen.getByRole('button', { name: 'Fix the link' })
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save link' }))

async function openForm() {
  render(<FixLink uid="alice" roundId="1" link={OLD} />)
  await userEvent.click(openButton())
}

async function type(text: string) {
  await userEvent.clear(field())
  await userEvent.type(field(), text)
}

beforeEach(() => {
  fixLink.mockReset().mockResolvedValue(undefined)
})

describe('FixLink', () => {
  it('opens on the current link, focused, and gives focus back on Cancel', async () => {
    await openForm()
    expect(field()).toHaveValue(OLD)
    expect(field()).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(openButton()).toHaveFocus()
    expect(fixLink).not.toHaveBeenCalled()
  })

  it('previews the new link and saves it', async () => {
    await openForm()
    expect(screen.queryByTitle(/^The new link/)).not.toBeInTheDocument()
    await type('open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC')
    expect(await screen.findByTitle('The new link on Spotify')).toBeInTheDocument()
    await save()
    expect(fixLink).toHaveBeenCalledWith(
      'alice',
      '1',
      'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC',
    )
    expect(openButton()).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('Link saved.')
  })

  it('refuses a bad link', async () => {
    await openForm()
    await type('http://youtu.be/xyz')
    await save()
    expect(field()).toHaveAccessibleDescription(/Use an https:\/\/ link/)
    expect(fixLink).not.toHaveBeenCalled()
  })

  it('just closes when the link has not changed', async () => {
    await openForm()
    await save()
    expect(openButton()).toBeInTheDocument()
    expect(fixLink).not.toHaveBeenCalled()
  })

  it('stays open with the new link when saving fails', async () => {
    fixLink.mockRejectedValue(new Error('offline'))
    await openForm()
    await type('https://youtu.be/xyz')
    await save()
    expect(await screen.findByRole('alert')).toHaveTextContent('Saving failed. Try again.')
    expect(field()).toHaveValue('https://youtu.be/xyz')
  })
})
