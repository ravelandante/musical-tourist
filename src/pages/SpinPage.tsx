import { useLayoutEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { canSpin, songsToRate } from '@/domain'
import { useMember } from '@/session/MemberContext'
import { useNow } from '@/session/useNow'
import { useRound } from '@/session/useRound'
import { SpinLanding, type Landing } from './SpinLanding'
import { SpinPanel } from './SpinPanel'
import { useTransitionClick } from './transition'
import { usePageTitle } from './usePageTitle'

/**
 * The next spinner's page: the wheel, away from the round it follows. Anyone who can't spin
 * right now is sent back to the round.
 */
export function SpinPage() {
  usePageTitle('Spin')
  const { user, group } = useMember()
  const { currentRoundId, nextSpinnerId } = group.state
  const round = useRound(currentRoundId)
  const now = useNow(round?.deadline.toMillis())
  const navigate = useNavigate()
  const transition = useTransitionClick()
  const [busy, setBusy] = useState(false)
  const [landing, setLanding] = useState<Landing | null>(null)

  // The button that leads here can be far down the round's page.
  useLayoutEffect(() => {
    document.documentElement.scrollTop = 0
  }, [])

  // The saved spin can arrive here live, making it someone else's turn, before spin() itself
  // returns. So once a spin is under way, stay for the wheel to land.
  const spinning = busy || landing !== null
  if (!spinning && round === undefined) {
    return (
      <main id="main" tabIndex={-1} className="page">
        <p role="status">Loading…</p>
      </main>
    )
  }
  const ready = canSpin({
    round: round ? { ...round, deadline: round.deadline.toDate() } : null,
    me: user.uid,
    nextSpinnerId,
    now,
  })
  if (!spinning && !ready) return <Navigate to="/" replace />

  return (
    <main id="main" tabIndex={-1} className="page">
      {landing ? (
        <SpinLanding landing={landing} onClose={() => navigate('/', { replace: true })} />
      ) : (
        <>
          <p className="back-link">
            <Link to="/" onClick={transition('/')}>
              {round ? '← Back to the postcards' : '← Round'}
            </Link>
          </p>
          <h1>Your turn to spin</h1>
          {!busy && round && songsToRate(round, group.memberIds, user.uid) > 0 && (
            <p className="note">
              You haven&apos;t rated this round yet, and its songs can&apos;t be rated once you
              spin.
            </p>
          )}
          <SpinPanel
            uid={user.uid}
            group={group}
            onBusy={setBusy}
            onSpun={({ country, slices }) =>
              setLanding({ id: Date.now(), kind: 'spin', country, slices })
            }
          />
        </>
      )}
    </main>
  )
}
