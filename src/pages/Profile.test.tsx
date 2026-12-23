import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG, PALETTE } from '@/domain'
import { createInvite, inviteUrl, updateProfile } from '@/firebase/membership'
import type { Group } from '@/firebase/model'
import { setRatingCategories, setTurnOrder, SettingsError } from '@/firebase/settings'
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

vi.mock('@/firebase/settings', () => ({
  setTurnOrder: vi.fn(),
  setRatingCategories: vi.fn(),
  SettingsError: class extends Error {},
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
  vi.mocked(setTurnOrder).mockReset().mockResolvedValue(undefined)
  vi.mocked(setRatingCategories).mockReset().mockResolvedValue(undefined)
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
    expect(within(card()).getByRole('status')).toHaveTextContent('Saved.')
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

  it('lets any member rearrange the turn order', async () => {
    renderProfile('bob')
    await userEvent.click(screen.getByRole('button', { name: 'Edit the turn order' }))
    const editor = screen.getByRole('group', { name: 'Edit the turn order' })
    expect(editor).toHaveTextContent('Bob still spins next')

    const up = within(editor).getByRole('button', { name: 'Move Alice up' })
    await userEvent.click(up)
    expect(
      within(editor)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([expect.stringContaining('Alice'), expect.stringContaining('Bob')])
    expect(screen.getByText('Alice: 1 of 2')).toBeInTheDocument()

    // At the top the button does nothing more, but keeps focus.
    expect(up).toHaveAttribute('aria-disabled', 'true')
    expect(up).toHaveFocus()
    await userEvent.click(up)

    await userEvent.click(within(editor).getByRole('button', { name: 'Save' }))
    expect(setTurnOrder).toHaveBeenCalledWith('bob', ['alice', 'bob'])
    expect(editor).not.toBeInTheDocument()
  })

  it('leaves the turn order alone on Cancel, and says why a save failed', async () => {
    renderProfile('alice')
    const edit = () => screen.getByRole('button', { name: 'Edit the turn order' })
    await userEvent.click(edit())
    await userEvent.click(screen.getByRole('button', { name: 'Move Bob down' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(setTurnOrder).not.toHaveBeenCalled()
    expect(screen.getByRole('list', { name: 'Turn order' })).toHaveTextContent('BobAlice')

    vi.mocked(setTurnOrder).mockRejectedValue(new SettingsError('The members have changed'))
    await userEvent.click(edit())
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('The members have changed')
  })

  it('shows the rating categories to everyone, with Edit for admins only', () => {
    renderProfile('bob')
    expect(screen.getByText('Vibe · Discovery · Sense of place · Replay')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Edit the rating categories' }),
    ).not.toBeInTheDocument()
  })

  it('lets an admin rename, remove, move and add categories', async () => {
    renderProfile('alice')
    await userEvent.click(screen.getByRole('button', { name: 'Edit the rating categories' }))
    const editor = screen.getByRole('form', { name: 'Edit the rating categories' })
    expect(editor).toHaveTextContent('Changes start from the next spin')

    const first = screen.getByRole('textbox', { name: 'Category 1' })
    await userEvent.clear(first)
    await userEvent.type(first, 'Mood')
    await userEvent.click(screen.getByRole('button', { name: 'Remove Discovery' }))
    expect(editor).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Move Replay up' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add a category' }))
    const added = screen.getByRole('textbox', { name: 'Category 4' })
    expect(added).toHaveFocus()
    await userEvent.type(added, 'Lyrics')
    await userEvent.click(within(editor).getByRole('button', { name: 'Save' }))

    expect(setRatingCategories).toHaveBeenCalledWith('alice', [
      { id: 'vibe', label: 'Mood' },
      { id: 'replay', label: 'Replay' },
      { id: 'place', label: 'Sense of place' },
      { id: expect.stringMatching(/^[a-z0-9-]{1,40}$/), label: 'Lyrics' },
    ])
    expect(editor).not.toBeInTheDocument()
  })

  it('keeps between one and eight categories, and says why a save failed', async () => {
    vi.mocked(setRatingCategories).mockRejectedValue(
      new SettingsError('Two categories have the same name'),
    )
    renderProfile('alice')
    await userEvent.click(screen.getByRole('button', { name: 'Edit the rating categories' }))
    const add = screen.getByRole('button', { name: 'Add a category' })
    for (let n = 5; n <= 8; n++) {
      await userEvent.click(add)
      await userEvent.type(screen.getByRole('textbox', { name: `Category ${n}` }), 'Vibe')
    }
    expect(add).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Two categories have the same name')

    for (let n = 8; n > 1; n--) {
      await userEvent.click(screen.getAllByRole('button', { name: /^Remove / })[0])
    }
    expect(screen.getByRole('button', { name: /^Remove / })).toBeDisabled()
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
