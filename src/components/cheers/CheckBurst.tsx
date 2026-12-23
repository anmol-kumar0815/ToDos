import type { CSSProperties } from 'react'

const POWER = {
  small: { count: 8, distance: 16 },
  medium: { count: 11, distance: 21 },
  big: { count: 14, distance: 27 },
}

/** A little ring and spray of dots from the checkbox when a task gets ticked. */
export function CheckBurst({ color, power }: { color: string; power: keyof typeof POWER }) {
  const { count, distance } = POWER[power]
  const palette = [color, '#6366f1', '#8b5cf6', '#f59e0b']
  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 size-0">
      <span
        className="absolute -left-3 -top-3 size-6 animate-ripple rounded-full"
        style={{ boxShadow: `0 0 0 2px ${color}` }}
      />
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="absolute left-0 top-0 size-1.5 animate-burst rounded-full"
          style={
            {
              '--angle': `${(360 / count) * i + (i % 2 ? 9 : -9)}deg`,
              '--distance': `${distance + (i % 3) * 4}px`,
              background: palette[i % palette.length],
            } as CSSProperties
          }
        />
      ))}
    </span>
  )
}
