import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timestamp } from 'firebase/firestore'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Round, Submission } from '@/firebase/model'
import { SubmitPanel } from './SubmitPanel'

const saveSubmission = vi.hoisted(() => vi.fn())
const mine = vi.hoisted(() => ({ current: null as Submission | null | undefined }))
vi.mock('@/firebase/submit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/firebase/submit')>()),
  saveSubmission,
}))
vi.mock('@/firebase', () => ({ db: {}, groupId: 'test' }))
vi.mock('@/session/useMySubmission', () => ({ useMySubmission: () => mine.current }))

const fetchMock = vi.fn<typeof fetch>()
const answer = (data: unknown) => Promise.resolve(new Response(JSON.stringify(data)))
const YOUTUBE = 'https://youtu.be/dQw4w9WgXcQ'
const SPOTIFY = 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'

async function changeLink(link: string) {
  const input = screen.getByLabelText('Link')
  await userEvent.clear(input)
  await userEvent.click(input)
  await userEvent.paste(link)
}

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

/** Types a link nothing can be looked up for, and goes to the song step. */
async function toSongStep() {
  await userEvent.type(screen.getByLabelText('Link'), 'youtu.be/abc')
  await press('Next')
}

const DEADLINE = new Date('2027-01-10T14:00:00Z')

function round(overrides: Partial<Round> = {}): Round {
  return {
    number: 1,
    season: 2027,
    spinnerId: 'alice',
    turnIndex: 0,
    spunAt: Timestamp.fromDate(new Date('2027-01-03T16:00:00Z')),
    deadline: Timestamp.fromDate(DEADLINE),
    country: 'ZA',
    rerolls: [],
    submissionStatus: {},
    flipped: {},
    ratedBy: {},
    ratingsRevealed: false,
    ...overrides,
  }
}

const SUBMISSION: Submission = {
  link: 'https://youtu.be/abc',
  title: 'Pata Pata',
  artist: 'Miriam Makeba',
  notes: '',
  tags: ['mbaqanga'],
  year: 1967,
  foundHow: '',
  edited: false,
}
const submitted = (late = false) =>
  round({ submissionStatus: { bob: { at: Timestamp.now(), late } } })

const renderPanel = (r = round()) => render(<SubmitPanel uid="bob" roundId="1" round={r} />)

describe('SubmitPanel', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-05T12:00:00Z'))
    mine.current = null
    fetchMock.mockReset().mockRejectedValue(new TypeError('offline'))
    vi.stubGlobal('fetch', fetchMock)
    saveSubmission.mockReset().mockResolvedValue({ created: true, late: false })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('submits a parsed song', async () => {
    renderPanel()
    await toSongStep()
    await userEvent.type(screen.getByLabelText('Title'), ' Pata Pata ')
    await userEvent.type(screen.getByLabelText('Artist'), 'Miriam Makeba')
    await press('Add a note or details')
    await userEvent.type(screen.getByLabelText('Genre tags (optional)'), 'mbaqanga, jazz')
    await userEvent.type(screen.getByLabelText('Release year (optional)'), '1967')
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(saveSubmission).toHaveBeenCalledWith('bob', '1', {
      link: 'https://youtu.be/abc',
      title: 'Pata Pata',
      artist: 'Miriam Makeba',
      notes: '',
      tags: ['mbaqanga', 'jazz'],
      year: 1967,
      foundHow: '',
    })
  })

  it("won't leave the link step without a link", async () => {
    renderPanel()
    await press('Next')
    expect(screen.getByText('Paste a link to the song')).toBeInTheDocument()
    expect(screen.getByLabelText('Link')).toHaveFocus()
  })

  it('shows errors instead of saving an incomplete song', async () => {
    renderPanel()
    await toSongStep()
    expect(screen.queryByText('Add the title')).not.toBeInTheDocument()
    await press('Submit')
    expect(saveSubmission).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Add the title')).toBeInTheDocument()
    await press('Add a note or details')
    expect(screen.getByLabelText('Title')).toHaveFocus()
  })

  it('submits from the song step without the extras', async () => {
    renderPanel()
    await toSongStep()
    await userEvent.type(screen.getByLabelText('Title'), 'Pata Pata')
    await userEvent.type(screen.getByLabelText('Artist'), 'Miriam Makeba')
    await press('Submit')
    expect(saveSubmission).toHaveBeenCalledWith(
      'bob',
      '1',
      expect.objectContaining({ title: 'Pata Pata', notes: '', year: null }),
    )
  })

  it('goes back without losing anything', async () => {
    renderPanel()
    await toSongStep()
    await userEvent.type(screen.getByLabelText('Title'), 'Pata Pata')
    await userEvent.type(screen.getByLabelText('Artist'), 'Miriam Makeba')
    await press('Add a note or details')
    await userEvent.type(screen.getByLabelText('Notes / talking points (optional)'), 'Xhosa')
    await press('← Back')
    expect(screen.getByLabelText('Title')).toHaveValue('Pata Pata')
    await press('← Back')
    expect(screen.getByLabelText('Link')).toHaveValue('youtu.be/abc')
    await press('Next')
    expect(screen.getByLabelText('Artist')).toHaveValue('Miriam Makeba')
    await press('Add a note or details')
    expect(screen.getByLabelText('Notes / talking points (optional)')).toHaveValue('Xhosa')
  })

  it('previews the player when editing, once the link can show one', async () => {
    mine.current = SUBMISSION
    renderPanel(submitted())
    await press('Edit')
    const link = screen.getByLabelText('Link')
    await userEvent.clear(link)
    await userEvent.type(link, 'soundcloud.com/artist')
    expect(screen.queryByTitle(/on SoundCloud$/)).not.toBeInTheDocument()
    await userEvent.type(link, '/track')
    expect(await screen.findByTitle('Your song on SoundCloud')).toBeInTheDocument()
    await userEvent.clear(link)
    expect(screen.queryByTitle(/on SoundCloud$/)).not.toBeInTheDocument()
  })

  it('opens the details when editing leaves an error in one', async () => {
    mine.current = { ...SUBMISSION, tags: [], year: null }
    renderPanel(submitted())
    await press('Edit')
    expect(screen.getByLabelText('Release year (optional)')).not.toBeVisible()
    await userEvent.click(screen.getByText('Add details (optional)'))
    await userEvent.type(screen.getByLabelText('Release year (optional)'), '67')
    await userEvent.click(screen.getByText('Add details (optional)'))
    await press('Save changes')
    expect(screen.getByLabelText('Release year (optional)')).toBeVisible()
    expect(screen.getByLabelText('Release year (optional)')).toHaveAttribute('aria-invalid', 'true')
  })

  it('warns that a submission after the deadline is late', () => {
    vi.setSystemTime(new Date(DEADLINE.getTime() + 60_000))
    renderPanel()
    expect(screen.getByText(/a late song still counts/)).toBeInTheDocument()
  })

  it('shows what was submitted, and whether it was on time', () => {
    mine.current = SUBMISSION
    renderPanel(submitted())
    const tag = screen.getByRole('region', { name: 'Your song · checked in' })
    expect(within(tag).getByText('Pata Pata')).toBeInTheDocument()
    expect(within(tag).getByText('Miriam Makeba')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open on YouTube ↗' })).toHaveAttribute(
      'href',
      'https://youtu.be/abc',
    )
    expect(screen.getByRole('status')).toHaveTextContent('Submitted on time')
  })

  it('warns that a short share link will get no player', async () => {
    renderPanel()
    const link = screen.getByLabelText('Link')
    await userEvent.type(link, 'spotify.link/abc')
    expect(link).toHaveAccessibleDescription(
      "Short share links can't show a player: paste the full link instead",
    )
  })

  it('shows a late submission as late', () => {
    mine.current = SUBMISSION
    renderPanel(submitted(true))
    expect(screen.getByRole('status')).toHaveTextContent('Submitted late')
  })

  it('edits with the form filled in', async () => {
    mine.current = SUBMISSION
    renderPanel(submitted())
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByLabelText('Genre tags (optional)')).toBeVisible()
    expect(screen.getByLabelText('Genre tags (optional)')).toHaveValue('mbaqanga')
    await userEvent.type(
      screen.getByLabelText('Notes / talking points (optional)'),
      'Sung in Xhosa',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(saveSubmission).toHaveBeenCalledWith(
      'bob',
      '1',
      expect.objectContaining({ notes: 'Sung in Xhosa', year: 1967 }),
    )
  })

  it('warns that changing the song after the deadline makes it late', async () => {
    vi.setSystemTime(new Date(DEADLINE.getTime() + 60_000))
    mine.current = SUBMISSION
    renderPanel(submitted())
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByText(/changing the link, title or artist will make it late/)).toBeVisible()
  })

  it('offers no edit once the card is flipped', () => {
    mine.current = { ...SUBMISSION, flippedAt: Timestamp.now() }
    renderPanel(submitted())
    expect(screen.getByRole('status')).toHaveTextContent('Submitted on time · flipped')
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
  })

  it('shows why a save failed', async () => {
    saveSubmission.mockRejectedValueOnce(new Error('denied'))
    mine.current = SUBMISSION
    renderPanel(submitted())
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Saving failed')
  })

  describe('autofill', () => {
    const PATA_PATA = {
      title: 'Miriam Makeba - Pata Pata (Official Audio)',
      author_name: 'A Label',
    }

    it('moves on from a pasted link with the title and artist filled in', async () => {
      fetchMock.mockImplementation(() => answer(PATA_PATA))
      renderPanel()
      await changeLink(YOUTUBE)
      expect(screen.getByText('Looking up the song…')).toBeInTheDocument()
      expect(await screen.findByLabelText('Title')).toHaveValue('Pata Pata')
      expect(screen.getByLabelText('Artist')).toHaveValue('Miriam Makeba')
      expect(screen.getByTitle('Your song on YouTube')).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: /^Step 2 of 3:\s*Check the song$/ })).toHaveFocus()
      expect(screen.queryByText('Looking up the song…')).not.toBeInTheDocument()
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('waits for Next when the link was typed', async () => {
      fetchMock.mockImplementation(() => answer(PATA_PATA))
      renderPanel()
      await userEvent.type(screen.getByLabelText('Link'), YOUTUBE)
      await waitFor(() => expect(fetchMock).toHaveBeenCalled())
      await waitFor(() =>
        expect(screen.queryByText('Looking up the song…')).not.toBeInTheDocument(),
      )
      expect(screen.queryByLabelText('Title')).not.toBeInTheDocument()
      await press('Next')
      expect(screen.getByLabelText('Title')).toHaveValue('Pata Pata')
    })

    it('puts the cursor in what is missing, even if Next came before the answer', async () => {
      fetchMock.mockImplementation(() => answer({ title: 'Soweto Blues' }))
      renderPanel()
      await changeLink(SPOTIFY)
      await press('Next')
      await waitFor(() => expect(screen.getByLabelText('Title')).toHaveValue('Soweto Blues'))
      await waitFor(() => expect(screen.getByLabelText('Artist')).toHaveFocus())
    })

    it('keeps what was typed when the link changes', async () => {
      fetchMock.mockImplementation(() => answer(PATA_PATA))
      renderPanel()
      await toSongStep()
      await userEvent.type(screen.getByLabelText('Artist'), 'Mama Africa')
      await press('← Back')
      await changeLink(YOUTUBE)
      expect(await screen.findByLabelText('Title')).toHaveValue('Pata Pata')
      expect(screen.getByLabelText('Artist')).toHaveValue('Mama Africa')
    })

    it("doesn't leave the last link's artist behind", async () => {
      fetchMock.mockImplementationOnce(() => answer(PATA_PATA))
      fetchMock.mockImplementationOnce(() => answer({ title: 'Soweto Blues' }))
      renderPanel()
      await changeLink(YOUTUBE)
      expect(await screen.findByLabelText('Artist')).toHaveValue('Miriam Makeba')
      await press('← Back')
      await changeLink(SPOTIFY)
      expect(await screen.findByLabelText('Title')).toHaveValue('Soweto Blues')
      expect(screen.getByLabelText('Artist')).toHaveValue('')
    })

    it('leaves the fields to fill in by hand when the lookup fails', async () => {
      renderPanel()
      await changeLink(YOUTUBE)
      expect(await screen.findByLabelText('Title')).toHaveValue('')
      expect(screen.getByLabelText('Title')).toHaveFocus()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it("offers a new link's title and artist when editing, without replacing yours", async () => {
      fetchMock.mockImplementation(() => answer({ title: 'Hugh Masekela - Grazing in the Grass' }))
      mine.current = SUBMISSION
      renderPanel(submitted())
      await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
      await changeLink(YOUTUBE)
      const offer = await screen.findByRole('button', {
        name: 'Use “Grazing in the Grass” by Hugh Masekela',
      })
      expect(screen.getByLabelText('Title')).toHaveValue('Pata Pata')
      await userEvent.click(offer)
      expect(screen.getByLabelText('Title')).toHaveValue('Grazing in the Grass')
      expect(screen.getByLabelText('Artist')).toHaveValue('Hugh Masekela')
      expect(offer).not.toBeInTheDocument()
    })

    it('offers only the title when the service gives no artist', async () => {
      fetchMock.mockImplementation(() => answer({ title: 'Soweto Blues' }))
      mine.current = SUBMISSION
      renderPanel(submitted())
      await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
      await changeLink(SPOTIFY)
      await userEvent.click(await screen.findByRole('button', { name: 'Use “Soweto Blues”' }))
      expect(screen.getByLabelText('Title')).toHaveValue('Soweto Blues')
      expect(screen.getByLabelText('Artist')).toHaveValue('Miriam Makeba')
    })
  })
})
