import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Activity } from '@/domain'
import type { MemberWithId } from '@/session/useMembers'
import { ActivityLog } from './ActivityLog'

const member = (uid: string, displayName: string): [string, MemberWithId] => [
  uid,
  { uid, displayName, colour: '#123456', joinedAt: null },
]
const members = new Map([member('alice', 'Alice'), member('bob', 'Bob')])
const at = new Date('2027-01-03T14:02:00Z')

const entries: Activity[] = [
  { type: 'spin', actorId: 'alice', at, payload: { country: 'PE' } },
  { type: 'reroll', actorId: 'alice', at, payload: { from: 'PE', to: 'MN' } },
  { type: 'submit', actorId: 'bob', at, payload: { late: true } },
  { type: 'flip', actorId: 'alice', at, payload: { ownerId: 'bob' } },
]

describe('ActivityLog', () => {
  it('lists every entry in order once opened', async () => {
    render(<ActivityLog entries={entries} members={members} />)
    await userEvent.click(screen.getByText('Round log (4)'))
    const lines = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(lines).toHaveLength(4)
    expect(lines[0]).toMatch(/^Alice spun 🇵🇪 Peru · /)
    expect(lines[1]).toMatch(/^Alice re-rolled 🇵🇪 Peru → 🇲🇳 Mongolia · /)
    expect(lines[2]).toMatch(/^Bob submitted late · /)
    expect(lines[3]).toMatch(/^Alice flipped Bob’s card · /)
  })

  it('shows nothing while loading or when empty', () => {
    const { container, rerender } = render(<ActivityLog entries={undefined} members={members} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<ActivityLog entries={[]} members={members} />)
    expect(container).toBeEmptyDOMElement()
  })
})
