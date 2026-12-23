import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../lib/motion'

/**
 * Follows `target`, gliding to each new value over `ms` (easing out) instead of jumping there.
 * A change mid-glide carries on from wherever it had got to. Jumps when reduced motion is on.
 */
export function useTweenedNumber(target: number, ms = 700): number {
  const [value, setValue] = useState(target)
  const current = useRef(target)

  useEffect(() => {
    const from = current.current
    if (from === target) return
    const duration = prefersReducedMotion() ? 0 : ms
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = duration > 0 ? Math.min(1, Math.max(0, (now - start) / duration)) : 1
      current.current = from + (target - from) * (1 - (1 - t) ** 3)
      setValue(current.current)
      if (t < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, ms])

  return value
}
