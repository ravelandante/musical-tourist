import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'
import { initialOf } from './format'
import { useTransitionClick } from './transition'

/** Small line icons, drawn on a 24-unit grid in the current text colour. */
const ICON: Record<string, ReactNode> = {
  // A ticket with a notch on each side.
  round: (
    <path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6Zm11-2v14" />
  ),
  // A globe: the outline, the equator and one meridian.
  map: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3Z" />
    </>
  ),
  // A passport with a globe on its cover.
  journal: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <circle cx="12" cy="11" r="3.5" />
      <path d="M9 17h6" />
    </>
  ),
  // Three bars.
  stats: <path d="M5 20V11m7 9V5m7 15v-6M3 20h18" />,
}

const LINKS = [
  { to: '/', label: 'Round', icon: 'round', end: true },
  { to: '/map', label: 'Map', icon: 'map', end: false },
  { to: '/journal', label: 'Journal', icon: 'journal', end: false },
  { to: '/stats', label: 'Stats', icon: 'stats', end: false },
]

export type HeaderMe = { name: string; colour: string }

/**
 * The passport-cover band on every member page: the name, the four places to go and your avatar
 * (which opens Profile). On phones the same nav sits in a tab bar along the bottom of the screen.
 */
export function SiteHeader({ me }: { me?: HeaderMe }) {
  const transition = useTransitionClick()
  return (
    <header className="site-header">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="site-header-inner">
        <Link to="/" className="site-name" onClick={transition('/')}>
          <span aria-hidden="true">✈</span> musical-tourist
        </Link>
        <nav aria-label="Main" className="site-nav">
          <ul>
            {LINKS.map((l) => (
              <li key={l.to}>
                <NavLink to={l.to} end={l.end} onClick={transition(l.to)}>
                  <svg
                    className="nav-icon"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    focusable="false"
                  >
                    {ICON[l.icon]}
                  </svg>
                  <span>{l.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <NavLink
          to="/profile"
          className="avatar-link"
          aria-label="Profile"
          onClick={transition('/profile')}
        >
          <span className="avatar" style={me ? { background: me.colour } : undefined}>
            {me ? initialOf(me.name) : ''}
          </span>
        </NavLink>
      </div>
    </header>
  )
}

/** The header for a signed-in member, with their own name and colour on the avatar. */
export function MemberSiteHeader() {
  const { user } = useMember()
  const me = useMembers()?.get(user.uid)
  const name = me?.displayName ?? user.displayName ?? ''
  return <SiteHeader me={me ? { name, colour: me.colour } : undefined} />
}
