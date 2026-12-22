import { useEffect, useState } from 'react'
import { canReroll, type GroupConfig, type WheelSlice } from '@/domain'
import { reroll, RerollError } from '@/firebase/reroll'
import type { Round } from '@/firebase/model'
import { useMemberSeason } from '@/session/useMemberSeason'

const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }

/** The spinner's Re-roll button, while the re-roll window is open. */
export function RerollPanel({
  uid,
  round,
  config,
  onRerolled,
}: {
  uid: string
  round: Round
  config: GroupConfig
  /** Hands the saved re-roll over for the wheel to land on. */
  onRerolled: (result: { country: string; slices: WheelSlice[] }) => void
}) {
  const memberSeason = useMemberSeason(round.season, uid)
  const [status, setStatus] = useState<'idle' | 'rerolling' | 'error'>('idle')
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => new Date())

  const spunAt = round.spunAt.toDate()
  const closesAtMs = spunAt.getTime() + config.rerollWindowMins * 60 * 1000

  // Re-render when the window closes, so the button goes away on time.
  useEffect(() => {
    const ms = closesAtMs - Date.now()
    if (ms <= 0) return
    const timer = setTimeout(() => setNow(new Date()), ms + 1000)
    return () => clearTimeout(timer)
  }, [closesAtMs])

  if (memberSeason === undefined) return null

  const check = canReroll({ ...round, spunAt }, uid, now, memberSeason ?? undefined, config)
  const left = config.rerollsPerSeason - (memberSeason?.rerollsUsed ?? 0)

  async function onReroll() {
    setStatus('rerolling')
    try {
      onRerolled(await reroll(uid))
      setStatus('idle')
    } catch (err) {
      setError(err instanceof RerollError ? err.message : 'The re-roll failed. Try again.')
      setStatus('error')
    }
  }

  if (!check.ok) {
    const why = {
      'not-spinner': null,
      'window-closed': null,
      'has-submissions': "Someone has already submitted, so this country can't be re-rolled.",
      'no-rerolls-left': `You've used all ${config.rerollsPerSeason} re-rolls this season.`,
    }[check.reason]
    return why && <p className="note">{why}</p>
  }

  return (
    <div className="reroll">
      <button onClick={onReroll} disabled={status === 'rerolling'}>
        {status === 'rerolling' ? 'Re-rolling…' : 'Re-roll'}
      </button>{' '}
      <span className="note">
        {left} of {config.rerollsPerSeason} left this season · until{' '}
        {new Date(closesAtMs).toLocaleTimeString(undefined, TIME)}
      </span>
      {status === 'error' && <p role="alert">{error}</p>}
    </div>
  )
}
