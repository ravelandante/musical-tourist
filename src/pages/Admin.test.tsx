import { render, screen } from '@testing-library/react'
import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@/domain'
import type { Group, Round } from '@/firebase/model'
import { MemberContext } from '@/session/MemberContext'
import type { MemberWithId } from '@/session/useMembers'
import { Admin } from './Admin'

const state = vi.hoisted(() => ({ round: undefined as Round | null | undefined }))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useRound', () => ({ useRound: () => state.round }))
vi.mock('@/session/useNow', () => ({ useNow: () => new Date('2027-01-05T10:00:00Z') }))

const member = (uid: string, displayName: string): [string, MemberWithId] => [
  uid,
  { uid, displayName, colour: '#123456', joinedAt: null },
]
const members = new Map([member('alice', 'Alice'), member('bob', 'Bob')])
vi.mock('@/session/useMembers', () => ({ useMembers: () => members }))

const group: Group = {
  name: 'Test',
  timezone: 'Africa/Johannesburg',
  memberIds: ['alice', 'bob'],
  adminIds: ['alice'],
  config: DEFAULT_CONFIG,
  state: { currentRoundId: '1', nextSpinnerId: 'bob', cycle: 1, playedThisCycle: ['FR'] },
}

const at = Timestamp.now()
const round: Round = {
  number: 1,
  season: 2027,
  spinnerId: 'alice',
  turnIndex: 0,
  spunAt: Timestamp.fromDate(new Date('2027-01-03T16:00:00Z')),
  deadline: Timestamp.fromDate(new Date('2027-01-10T14:00:00Z')),
  country: 'FR',
  rerolls: [],
  submissionStatus: { alice: { at, late: false }, bob: { at, late: false } },
  flipped: { alice: true },
  ratedBy: {},
  ratingsRevealed: false,
}

function renderAdmin(uid: string, g: Group = group) {
  return render(
    <MemberContext value={{ user: { uid } as User, group: g }}>
      <Admin />
    </MemberContext>,
  )
}

const fact = (label: string) => screen.getByText(label).nextElementSibling?.textContent

describe('Admin', () => {
  beforeEach(() => {
    state.round = round
  })

  it('turns away members who are not admins', () => {
    renderAdmin('bob')
    expect(screen.getByText("This page is only for the group's admins.")).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Current round' })).not.toBeInTheDocument()
  })

  it('treats a group without an admins list as having no admins', () => {
    renderAdmin('alice', { ...group, adminIds: undefined })
    expect(screen.getByText("This page is only for the group's admins.")).toBeInTheDocument()
  })

  it("shows an admin the current round's state", () => {
    renderAdmin('alice')
    expect(document.title).toBe('Admin · musical-tourist')
    expect(fact('Round')).toBe('1: 🇫🇷 France')
    expect(fact('Spun by')).toMatch(/^Alice, /)
    expect(fact('Cards flipped')).toBe('1 / 2')
    expect(fact('Ratings')).toBe('Hidden')
    expect(fact('Next spin')).toBe('Locked')
    expect(fact('Next spinner')).toBe('Bob')
  })

  it('shows the next spin unlocked once every card is flipped', () => {
    state.round = { ...round, flipped: { alice: true, bob: true }, ratingsRevealed: true }
    renderAdmin('alice')
    expect(fact('Cards flipped')).toBe('2 / 2')
    expect(fact('Ratings')).toBe('Revealed')
    expect(fact('Next spin')).toBe('Unlocked')
  })

  it('says when there is no round yet', () => {
    state.round = null
    renderAdmin('alice', { ...group, state: { ...group.state, currentRoundId: null } })
    expect(screen.getByText('No round yet: nobody has spun.')).toBeInTheDocument()
  })
})
