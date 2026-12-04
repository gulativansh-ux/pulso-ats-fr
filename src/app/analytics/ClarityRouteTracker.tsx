import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { setClarityPage } from '../../lib/clarity'

export function ClarityRouteTracker() {
  const { pathname } = useLocation()

  useEffect(() => {
    setClarityPage(pathname)
  }, [pathname])

  return null
}
