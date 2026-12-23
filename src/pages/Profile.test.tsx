import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG, PALETTE } from '@/domain'
import { createInvite, inviteUrl, updateProfile } from '@/firebase/membership'
import type { Group } from '@/firebase/model'
import { MemberContext } from '@/session/MemberContext'
import type { MemberWithId } from '@/session/useMembers'
import { Profile } from './Profile'

vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/firebase/auth', () => ({ signOut: vi.fn() }))
vi.mock('@/firebase/membership', () => ({
  createInvite: vi.fn(),
  inviteUrl: vi.fn(),
  updateProfile: vi.fn(),
}))

const members = new Map<string, MemberWithId>([
  [
    'alice',
    {
      uid: 'alice',
      displayName: 'Alice',
      colour: PALETTE[0],
      joinedAt: Timestamp.fromDate(new Date('2026-12-15T12:00:00Z')),
    },
  ],
  ['bob', { uid: 'bob', displayName: 'Bob', colour: PALETTE[1], joinedAt: null }],
])
vi.mock('@/session/useMembers', () => ({ useMembers: () => members }))

const group: Group = {
  name: 'Test',
  timezone: 'Africa/Johannesburg',
  memberIds: ['bob', 'alice'],
  adminIds: ['alice'],
  config: DEFAULT_CONFIG,
  state: { currentRoundId: '1', nextSpinnerId: 'bob', cycle: 1, playedThisCycle: [] },
}

function renderProfile(uid: string) {
  render(
    <MemoryRouter>
      <MemberContext value={{ user: { uid, email: `${uid}@example.com` } as User, group }}>
        <Profile />
      </MemberContext>
    </MemoryRouter>,
  )
}

const card = () => screen.getByRole('region', { name: /Alice|Edit your details/ })

beforeEach(() => {
  vi.mocked(updateProfile).mockReset()
})

describe('Profile', () => {
  it('shows your passport ID card', () => {
    renderProfile('alice')
    expect(screen.getByRole('heading', { level: 2, name: 'Alice' })).toBeInTheDocument()
    expect(card()).toHaveTextContent(/Member since\s*December 2026/)
    expect(card()).toHaveTextContent('alice@example.com')
  })

  it('says when the join date is missing', () => {
    renderProfile('bob')
    expect(screen.getByRole('region', { name: 'Bob' })).toHaveTextContent('Member since–')
  })

  it('edits in place and saves the cleaned name and colour', async () => {
    vi.mocked(updateProfile).mockResolvedValue(undefined)
    renderProfile('alice')
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))

    const name = screen.getByRole('textbox', { name: 'Name' })
    expect(name).toHaveValue('Alice')
    expect(screen.getByRole('radio', { name: 'Colour 1' })).toBeChecked()

    await userEvent.clear(name)
    await userEvent.type(name, '  Ally  ')
    await userEvent.click(screen.getByRole('radio', { name: 'Colour 3' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(updateProfile).toHaveBeenCalledWith('alice', {
      displayName: 'Ally',
      colour: PALETTE[2],
    })
    expect(screen.getByRole('status')).toHaveTextContent('Saved.')
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
  })

  it('keeps the machine-readable strip in step while editing, without the email', async () => {
    renderProfile('alice')
    const strip = () => card().querySelector('.machine-strip')!
    expect(strip()).toHaveTextContent('P<TEST<<ALICE<')
    expect(strip()).toHaveTextContent('<261215')
    expect(strip()).not.toHaveTextContent(/example/i)

    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), ' B')
    expect(strip()).toHaveTextContent('P<TEST<<ALICE<B<')
  })

  it('throws changes away on Cancel', async () => {
    renderProfile('alice')
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'zzz')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(updateProfile).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 2, name: 'Alice' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Alice')
  })

  it('stays in edit mode when saving fails', async () => {
    vi.mocked(updateProfile).mockRejectedValue(new Error('nope'))
    renderProfile('alice')
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save")
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeInTheDocument()
  })

  it('lists the turn order', () => {
    renderProfile('alice')
    const order = screen.getByRole('list', { name: 'Turn order' })
    expect(
      within(order)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Bob', 'Alice'])
  })

  it('creates and copies an invite link', async () => {
    vi.mocked(createInvite).mockResolvedValue('abc')
    vi.mocked(inviteUrl).mockReturnValue('https://example.com/join/abc')
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderProfile('alice')

    await userEvent.click(screen.getByText('Invite someone'))
    await userEvent.click(screen.getByRole('button', { name: 'Create invite link' }))
    expect(createInvite).toHaveBeenCalledWith('alice')
    expect(screen.getByRole('textbox', { name: 'Invite link' })).toHaveValue(
      'https://example.com/join/abc',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }))
    expect(writeText).toHaveBeenCalledWith('https://example.com/join/abc')
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument()
  })

  it('links admins to the Admin page', () => {
    renderProfile('alice')
    expect(screen.getByRole('link', { name: 'Correct the current round' })).toHaveAttribute(
      'href',
      '/admin',
    )
  })

  it('shows no Admin row to other members', () => {
    renderProfile('bob')
    expect(screen.queryByRole('heading', { name: 'Admin' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Correct the current round' }),
    ).not.toBeInTheDocument()
  })
})
