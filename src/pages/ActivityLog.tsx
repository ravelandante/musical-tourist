import { describeActivity, type Activity } from '@/domain'
import type { MemberWithId } from '@/session/useMembers'
import { countryLabel, formatLocalTime, formatShortTime } from './format'

/** The round's activity, oldest first, folded away until opened. */
export function ActivityLog({
  entries,
  members,
}: {
  entries: Activity[] | undefined
  members: Map<string, MemberWithId> | null
}) {
  if (!entries || entries.length === 0) return null
  const name = (uid: string) => members?.get(uid)?.displayName ?? '…'

  return (
    <details className="activity">
      <summary>Round log ({entries.length})</summary>
      <ol>
        {entries.map((entry, i) => (
          <li key={i}>
            {describeActivity(entry, name, countryLabel, (ms) => formatLocalTime(new Date(ms)))}{' '}
            <time className="note" dateTime={entry.at.toISOString()}>
              · {formatShortTime(entry.at)}
            </time>
          </li>
        ))}
      </ol>
    </details>
  )
}
