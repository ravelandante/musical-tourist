import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { SiteHeader } from './SiteHeader'

function renderAt(path: string, me?: { name: string; colour: string }) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <SiteHeader me={me} />
    </MemoryRouter>,
  )
}

describe('SiteHeader', () => {
  it('links the four places to go and marks the one you are on', () => {
    renderAt('/map')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['Round', 'Map', 'Journal', 'Stats'])
    expect(within(nav).getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Round' })).not.toHaveAttribute('aria-current')
    expect(within(nav).getByRole('link', { name: 'Journal' })).toHaveAttribute('href', '/journal')
  })

  it('opens Profile from your avatar, showing your initial in your colour', () => {
    renderAt('/profile', { name: 'fynn', colour: 'rgb(36, 73, 126)' })
    const avatar = screen.getByRole('link', { name: 'Profile' })
    expect(avatar).toHaveAttribute('href', '/profile')
    expect(avatar).toHaveAttribute('aria-current', 'page')
    expect(avatar).toHaveTextContent('F')
    expect(avatar.querySelector('.avatar')).toHaveStyle({ background: 'rgb(36, 73, 126)' })
  })

  it('leaves Admin out of the nav', () => {
    renderAt('/admin')
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
  })
})
