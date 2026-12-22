import { NavLink } from 'react-router'

const LINKS = [
  { to: '/', label: 'This round', end: true },
  { to: '/map', label: 'Map' },
  { to: '/archive', label: 'Archive' },
  { to: '/stats', label: 'Stats' },
  { to: '/profile', label: 'Profile' },
]

const ADMIN_LINK = { to: '/admin', label: 'Admin', end: false }

/** The passport-cover band on every member page: the name and the way around. */
export function SiteHeader({ isAdmin = false }: { isAdmin?: boolean }) {
  const links = isAdmin ? [...LINKS, ADMIN_LINK] : LINKS
  return (
    <header className="site-header">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <p className="site-name">
        <span aria-hidden="true">✈</span> musical-tourist
      </p>
      <nav aria-label="Main">
        <ul>
          {links.map((l) => (
            <li key={l.to}>
              <NavLink to={l.to} end={l.end}>
                {l.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}
