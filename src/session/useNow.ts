import { useEffect, useState } from 'react'

/**
 * The current time, refreshed every minute, and just after `alsoAtMs` (say, a deadline) so that
 * what changes then doesn't wait for the next minute.
 */
export function useNow(alsoAtMs?: number): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      const until = alsoAtMs === undefined ? 0 : alsoAtMs + 1 - Date.now()
      timer = setTimeout(
        () => {
          setNow(new Date())
          schedule()
        },
        until > 0 ? Math.min(until, 60_000) : 60_000,
      )
    }
    schedule()
    return () => clearTimeout(timer)
  }, [alsoAtMs])
  return now
}
