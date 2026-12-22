import type { User } from 'firebase/auth'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { cleanDisplayName, defaultColour, inviteState, MAX_NAME_LENGTH } from '@/domain'
import { fetchInvite, redeemInvite } from '@/firebase/membership'
import { ColourPicker } from './ColourPicker'

type InviteCheck = 'loading' | 'missing' | 'used' | 'expired' | 'valid'

export function Join({
  user,
  isMember,
  onJoined,
}: {
  user: User
  isMember: boolean
  onJoined: () => void
}) {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const [check, setCheck] = useState<InviteCheck>('loading')
  const [name, setName] = useState(user.displayName ?? '')
  const [colour, setColour] = useState(() => defaultColour(user.uid))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (isMember) return
    let cancelled = false
    fetchInvite(token)
      .then((invite) => {
        if (cancelled) return
        if (!invite?.createdAt) return setCheck('missing')
        setCheck(inviteState({ ...invite, createdAt: invite.createdAt.toDate() }, new Date()))
      })
      .catch(() => !cancelled && setCheck('missing'))
    return () => {
      cancelled = true
    }
  }, [token, isMember])

  if (isMember) {
    return (
      <main className="page">
        <h1>You're already in the group</h1>
        <Link to="/">Go to this round</Link>
      </main>
    )
  }

  if (check !== 'valid') {
    const message = {
      loading: 'Checking your invite…',
      missing: "This invite link doesn't work. Ask for a new one.",
      used: 'This invite link has already been used. Ask for a new one.',
      expired: 'This invite link has expired. Ask for a new one.',
    }[check]
    return (
      <main className="page">
        <h1>Join musical-tourist</h1>
        <p role={check === 'loading' ? 'status' : 'alert'}>{message}</p>
      </main>
    )
  }

  const cleanName = cleanDisplayName(name)

  async function join(e: FormEvent) {
    e.preventDefault()
    if (!cleanName) return
    setBusy(true)
    setError(null)
    try {
      await redeemInvite(user.uid, token, { displayName: cleanName, colour })
      onJoined()
      navigate('/', { replace: true })
    } catch {
      setError("Couldn't join. The invite may have just been used or expired.")
      setBusy(false)
    }
  }

  return (
    <main className="page">
      <h1>Join musical-tourist</h1>
      <p>You've been invited. Pick how the others will see you.</p>
      <form onSubmit={join}>
        <label>
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_NAME_LENGTH}
            required
          />
        </label>
        <ColourPicker value={colour} onChange={setColour} />
        <button type="submit" disabled={!cleanName || busy}>
          {busy ? 'Joining…' : 'Join the group'}
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  )
}
