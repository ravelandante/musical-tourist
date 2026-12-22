import { NavLink } from 'react-router'

const LINKS = [
  { to: '/', label: 'This round', end: true },
  { to: '/map', label: 'Map' },
  { to: '/archive', label: 'Archive' },
  { to: '/stats', label: 'Stats' },
  { to: '/profile', label: 'Profile' },
]

/** The passport-cover band on every member page: the name and the way around. */
export function SiteHeader() {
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
          {LINKS.map((l) => (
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
