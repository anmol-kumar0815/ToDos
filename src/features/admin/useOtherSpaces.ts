import { useEffect, useState } from 'react'
import { getOtherSpaces, type OtherSpace } from './adminService'

/**
 * Spaces the admin can open read-only, loaded once `admin` is true. Any error (including the
 * migration not being applied yet) leaves the list empty, so the option simply doesn't show.
 */
export function useOtherSpaces(admin: boolean): OtherSpace[] {
  const [spaces, setSpaces] = useState<OtherSpace[]>([])

  useEffect(() => {
    if (!admin) return
    let cancelled = false
    getOtherSpaces()
      .then((list) => !cancelled && setSpaces(list))
      .catch(() => !cancelled && setSpaces([]))
    return () => {
      cancelled = true
    }
  }, [admin])

  return admin ? spaces : []
}
