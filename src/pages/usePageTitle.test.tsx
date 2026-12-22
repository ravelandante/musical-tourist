import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { usePageTitle } from './usePageTitle'

describe('usePageTitle', () => {
  it('names the tab after the page, and puts it back on leaving', () => {
    const { unmount } = renderHook(() => usePageTitle('Map'))
    expect(document.title).toBe('Map · musical-tourist')
    unmount()
    expect(document.title).toBe('musical-tourist')
  })
})
