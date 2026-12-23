import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MORPH_NAME, TRANSITION_CLASS, stampOf, useTransitionClick } from './transition'

const motion = vi.hoisted(() => ({ reduced: false }))
vi.mock('./motion', () => ({ reducedMotion: () => motion.reduced }))

/** A stand-in for document.startViewTransition that records what each page looked like. */
function fakeViewTransitions() {
  const seen: {
    before: string | null
    namesBefore: string[]
    after: string | null
    names: string[]
  }[] = []
  let finish = () => {}
  const start = vi.fn((update: () => Promise<void> | void) => {
    const entry = {
      before: heading(),
      namesBefore: named(),
      after: null as string | null,
      names: [] as string[],
    }
    seen.push(entry)
    const done = Promise.resolve(update()).then(() => {
      entry.after = heading()
      entry.names = named()
    })
    const finished = new Promise<void>((resolve) => {
      finish = () => void done.then(() => resolve())
    })
    return { ready: done, updateCallbackDone: done, finished, skipTransition: () => {} }
  })
  Object.defineProperty(document, 'startViewTransition', { value: start, configurable: true })
  return { start, seen, finish: () => act(async () => finish()) }
}

const heading = () => document.querySelector('h1')?.textContent ?? null
const named = () =>
  [...document.querySelectorAll<HTMLElement | SVGElement>('[style]')]
    .filter((el) => el.style.viewTransitionName === MORPH_NAME)
    .map((el) => el.getAttribute('aria-label') ?? el.getAttribute('class') ?? '')

function Journal() {
  const transition = useTransitionClick()
  return (
    <main>
      <h1>Journal</h1>
      {[1, 2].map((n) => (
        <Link
          key={n}
          to={`/journal/${n}`}
          className="journal-stamp"
          data-round={n}
          onClick={transition(`/journal/${n}`, { morph: { from: stampOf(n), to: '.ticket' } })}
        >
          <svg className="stamp" aria-label={`Stamp ${n}`} />
        </Link>
      ))}
      <Link to="/stats" onClick={transition('/stats')}>
        Stats
      </Link>
    </main>
  )
}

/** A round page whose ticket only turns up when `loaded` is true, like one read from Firestore. */
function RoundPage({ loaded }: { loaded: boolean }) {
  return (
    <main>
      <h1>Round</h1>
      {loaded && <section className="ticket">Ticket</section>}
    </main>
  )
}

function renderApp(roundLoaded = true) {
  return render(
    <MemoryRouter initialEntries={['/journal']} useTransitions={false}>
      <Routes>
        <Route path="/journal" element={<Journal />} />
        <Route path="/journal/:n" element={<RoundPage loaded={roundLoaded} />} />
        <Route path="/stats" element={<h1>Stats</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  motion.reduced = false
})

afterEach(() => {
  // @ts-expect-error: jsdom has no view transitions; take the fake away again.
  delete document.startViewTransition
  vi.useRealTimers()
})

describe('useTransitionClick', () => {
  it('runs a plain click as a view transition, the new page in place before it ends', async () => {
    const vt = fakeViewTransitions()
    renderApp()
    await userEvent.click(screen.getByRole('link', { name: 'Stats' }))

    expect(vt.start).toHaveBeenCalledOnce()
    await vt.finish()
    expect(vt.seen[0]).toMatchObject({ before: 'Journal', after: 'Stats' })
  })

  it('holds the header and tab bar still only while it runs', async () => {
    const vt = fakeViewTransitions()
    renderApp()
    await userEvent.click(screen.getByRole('link', { name: 'Stats' }))
    expect(document.documentElement).toHaveClass(TRANSITION_CLASS)

    await vt.finish()
    expect(document.documentElement).not.toHaveClass(TRANSITION_CLASS)
  })

  it('grows only the tapped stamp into the ticket, then takes the names off', async () => {
    const vt = fakeViewTransitions()
    renderApp()
    await userEvent.click(screen.getByLabelText('Stamp 2'))
    await vt.finish()

    expect(vt.seen[0]).toMatchObject({ namesBefore: ['Stamp 2'], names: ['ticket'] })
    expect(named()).toEqual([])
  })

  it("just fades when the ticket doesn't turn up in time", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const vt = fakeViewTransitions()
    renderApp(false)
    fireEvent.click(screen.getByLabelText('Stamp 1'))
    await act(async () => vi.advanceTimersByTimeAsync(500))
    await vt.finish()
    expect(vt.seen[0]).toMatchObject({ after: 'Round', names: [] })
  })

  it('navigates instantly without view transitions', async () => {
    renderApp()
    await userEvent.click(screen.getByRole('link', { name: 'Stats' }))
    expect(heading()).toBe('Stats')
  })

  it('navigates instantly when the viewer asked for less motion', async () => {
    motion.reduced = true
    const vt = fakeViewTransitions()
    renderApp()
    await userEvent.click(screen.getByRole('link', { name: 'Stats' }))
    expect(vt.start).not.toHaveBeenCalled()
    expect(heading()).toBe('Stats')
  })

  it('leaves modified clicks to the browser', () => {
    // jsdom can't open new tabs; stop it trying once the link has had its say.
    const stop = (e: Event) => e.preventDefault()
    window.addEventListener('click', stop)
    const vt = fakeViewTransitions()
    renderApp()
    for (const mod of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }]) {
      fireEvent.click(screen.getByRole('link', { name: 'Stats' }), mod)
    }
    fireEvent.click(screen.getByRole('link', { name: 'Stats' }), { button: 1 })
    expect(vt.start).not.toHaveBeenCalled()
    window.removeEventListener('click', stop)
  })
})
