import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Embed } from './Embed'

const SPOTIFY = 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc'

describe('Embed', () => {
  it('shows the player, with a link to open it on the service', () => {
    render(<Embed link={SPOTIFY} label="Pata Pata by Miriam Makeba" />)
    const player = screen.getByTitle('Pata Pata by Miriam Makeba on Spotify')
    expect(player).toHaveAttribute(
      'src',
      'https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC',
    )
    expect(player).toHaveStyle({ height: '152px' })
    expect(screen.getByRole('link', { name: 'Open on Spotify ↗' })).toHaveAttribute('href', SPOTIFY)
  })

  it('sizes a YouTube player 16:9', () => {
    render(<Embed link="https://youtu.be/dQw4w9WgXcQ" label="Song" />)
    expect(screen.getByTitle('Song on YouTube')).toHaveStyle({ aspectRatio: '16 / 9' })
  })

  it('falls back to a plain link when there is no player', () => {
    const link = 'https://miriam.bandcamp.com/track/pata-pata'
    const { container } = render(<Embed link={link} label="Song" />)
    expect(container.querySelector('iframe')).toBeNull()
    expect(screen.getByRole('link', { name: 'Open on Bandcamp ↗' })).toHaveAttribute('href', link)
  })
})
