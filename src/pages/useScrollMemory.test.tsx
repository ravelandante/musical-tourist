import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { SCROLL_KEY, useScrollMemory } from './useScrollMemory'

/** jsdom has no layout, so #root's scrolling is played by hand: it stops at `tallest`. */
let root: HTMLElement
let tallest: number

beforeEach(() => {
  sessionStorage.clear()
  tallest = 1000
  let top = 0
  root = document.createElement('div')
  root.id = 'root'
  Object.defineProperty(root, 'scrollTop', {
    get: () => top,
    set: (to: number) => {
      top = Math.min(to, tallest)
    },
  })
  document.body.append(root)
})
afterEach(() => root.remove())

function Page() {
  useScrollMemory()
  const navigate = useNavigate()
  return (
    <>
      <Link to="/stats">Stats</Link>
      <Link to="#main">Skip</Link>
      <button onClick={() => navigate(-1)}>Back</button>
    </>
  )
}
const open = () =>
  render(
    <MemoryRouter>
      <Page />
    </MemoryRouter>,
    { container: root },
  )
const scrollTo = (to: number) => {
  root.scrollTop = to
  fireEvent.scroll(root)
}

it('opens a new page at the top, and goes back to where the reader was', () => {
  open()
  scrollTo(600)
  fireEvent.click(screen.getByText('Stats'))
  expect(root.scrollTop).toBe(0)
  fireEvent.click(screen.getByText('Back'))
  expect(root.scrollTop).toBe(600)
})

it('stays put for a link within the page', () => {
  open()
  scrollTo(600)
  fireEvent.click(screen.getByText('Skip'))
  expect(root.scrollTop).toBe(600)
})

it('waits for a page that is still loading, unless the reader takes over', async () => {
  open()
  scrollTo(600)
  fireEvent.click(screen.getByText('Stats'))
  tallest = 100
  fireEvent.click(screen.getByText('Back'))
  expect(root.scrollTop).toBe(100)
  tallest = 1000
  await waitFor(() => expect(root.scrollTop).toBe(600))

  fireEvent.click(screen.getByText('Stats'))
  tallest = 100
  fireEvent.click(screen.getByText('Back'))
  fireEvent.pointerDown(window)
  tallest = 1000
  await act(() => new Promise((resolve) => setTimeout(resolve, 60)))
  expect(root.scrollTop).toBe(100)
})

it('keeps the positions over a reload', () => {
  open()
  scrollTo(600)
  fireEvent(window, new Event('pagehide'))
  expect(JSON.parse(sessionStorage.getItem(SCROLL_KEY)!)).toEqual([['default', 600]])
})
