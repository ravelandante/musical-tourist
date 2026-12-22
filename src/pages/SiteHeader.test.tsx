import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { SiteHeader } from './SiteHeader'

describe('SiteHeader', () => {
  it('links every page and marks the one you are on', () => {
    render(
      <MemoryRouter initialEntries={['/map']}>
        <SiteHeader />
      </MemoryRouter>,
    )
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual([
      'This round',
      'Map',
      'Archive',
      'Stats',
      'Profile',
    ])
    expect(within(nav).getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'This round' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('adds the Admin link for admins only', () => {
    const { unmount } = render(
      <MemoryRouter>
        <SiteHeader />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
    unmount()

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <SiteHeader isAdmin />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('aria-current', 'page')
  })
})
