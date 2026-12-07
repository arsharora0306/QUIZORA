import { useEffect, useState } from 'react'

const MOBILE_UA_PATTERN =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i

export function isDesktopAttemptAllowed(
  width: number,
  userAgent: string,
): boolean {
  if (MOBILE_UA_PATTERN.test(userAgent)) {
    return false
  }
  return width >= 1024
}

export function useIsDesktopAttemptAllowed(): boolean {
  const [allowed, setAllowed] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return true
    }
    return isDesktopAttemptAllowed(window.innerWidth, navigator.userAgent)
  })

  useEffect(() => {
    const update = () => {
      setAllowed(
        isDesktopAttemptAllowed(window.innerWidth, navigator.userAgent),
      )
    }

    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  return allowed
}
