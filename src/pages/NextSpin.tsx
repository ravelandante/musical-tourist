import { Link } from 'react-router'
import { useTransitionClick } from './transition'

/** Tells the next spinner it's their turn. The wheel has its own page, away from the postcards. */
export function NextSpin() {
  const transition = useTransitionClick()
  return (
    <>
      <h2>You&apos;re up next</h2>
      <p>
        <Link to="/spin" className="button-link" onClick={transition('/spin')}>
          Spin the next country
        </Link>
      </p>
    </>
  )
}
