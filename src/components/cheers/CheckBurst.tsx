import type { CSSProperties } from 'react'

const POWER = {
  small: { count: 14, distance: 30, rings: 1 },
  medium: { count: 18, distance: 38, rings: 1 },
  big: { count: 24, distance: 44, rings: 2 },
}

const PALETTE = ['#6366f1', '#8b5cf6', '#f59e0b', '#ec4899', '#10b981']

/** A steady 0–1 value per piece, so the burst looks scattered without changing between renders. */
const jitter = (i: number, salt: number) => (((i + 1) * 9301 + salt * 49297) % 233280) / 233280

/**
 * A flash, a ring and a spray of dots and confetti strips from the checkbox when a task gets
 * ticked. Bigger for high-priority and urgent tasks.
 */
export function CheckBurst({ color, power }: { color: string; power: keyof typeof POWER }) {
  const { count, distance, rings } = POWER[power]
  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 size-0">
      <span
        className="absolute -left-3 -top-3 size-6 animate-flash rounded-full"
        style={{ background: `radial-gradient(circle, ${color}80 0%, ${color}00 70%)` }}
      />
      {Array.from({ length: rings }, (_, r) => (
        <span
          key={`ring-${r}`}
          className="absolute -left-3 -top-3 size-6 animate-ripple rounded-full"
          style={{ boxShadow: `0 0 0 3px ${color}`, animationDelay: `${r * 150}ms` }}
        />
      ))}
      {Array.from({ length: count }, (_, i) => {
        // Every third piece is part of a closer, slightly later wave, so the middle isn't empty.
        const inner = i % 3 === 2
        // Alternate round dots and short strips; strips point the way they fly.
        const strip = i % 2 === 1
        const size = 5 + Math.round(jitter(i, 1) * 4)
        return (
          <span
            key={i}
            className="absolute left-0 top-0 animate-burst rounded-full"
            style={
              {
                width: strip ? Math.max(3, size - 3) : size,
                height: strip ? size + 6 : size,
                '--angle': `${(360 / count) * i + (jitter(i, 2) - 0.5) * 22}deg`,
                '--distance': `${Math.round((inner ? 0.55 : 1) * distance * (0.85 + jitter(i, 3) * 0.3))}px`,
                background: i % 3 === 0 ? color : PALETTE[i % PALETTE.length],
                animationDelay: inner ? '70ms' : '0ms',
              } as CSSProperties
            }
          />
        )
      })}
    </span>
  )
}
