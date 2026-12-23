import { useLayoutEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { canSpin, stillToRate } from '@/domain'
import { useMember } from '@/session/MemberContext'
import { useMembers } from '@/session/useMembers'
import { useNow } from '@/session/useNow'
import { useRound } from '@/session/useRound'
import { listNames } from './format'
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
  const members = useMembers()
  const { currentRoundId, nextSpinnerId } = group.state
  const round = useRound(currentRoundId)
  const now = useNow(round?.deadline.toMillis())
  const navigate = useNavigate()
  const transition = useTransitionClick()
  const [busy, setBusy] = useState(false)
  const [landing, setLanding] = useState<Landing | null>(null)

  // The button that leads here can be far down the round's page. (On phones, see useScrollMemory.)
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

  const unrated = !busy && round ? stillToRate(round, group.memberIds, user.uid) : []
  const name = (uid: string) => (uid === user.uid ? 'you' : (members?.get(uid)?.displayName ?? '…'))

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
          <SpinPanel
            uid={user.uid}
            group={group}
            onBusy={setBusy}
            warning={
              unrated.length > 0 && (
                <p className="spin-warning">
                  <strong>Not everyone has rated.</strong> Still to rate:{' '}
                  {listNames(unrated.map(name))}. This round&apos;s songs can&apos;t be rated once
                  you spin.
                </p>
              )
            }
            onSpun={({ country, slices }) =>
              setLanding({ id: Date.now(), kind: 'spin', country, slices })
            }
          />
        </>
      )}
    </main>
  )
}
