import { useEffect } from 'react'

const APP = 'musical-tourist'

/** Names the browser tab (and what a screen reader reads for the page) after the page. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · ${APP}`
    return () => {
      document.title = APP
    }
  }, [title])
}
