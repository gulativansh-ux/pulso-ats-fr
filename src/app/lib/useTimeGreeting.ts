import { useEffect, useState } from 'react'
import { getTimeGreeting } from './greeting'

/** Recomputes greeting on an interval and when the tab becomes visible again. */
export function useTimeGreeting() {
  const [greeting, setGreeting] = useState(() => getTimeGreeting())

  useEffect(() => {
    const sync = () => setGreeting(getTimeGreeting())
    const id = window.setInterval(sync, 60_000)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') sync()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return greeting
}
