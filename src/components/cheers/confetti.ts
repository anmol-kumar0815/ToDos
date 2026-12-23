import { prefersReducedMotion } from '../../lib/motion'

// The two people's colors plus the app's accents.
const COLORS = ['#2a78d6', '#eb6834', '#6366f1', '#8b5cf6', '#f59e0b', '#ec4899', '#10b981']

type Piece = {
  x: number
  y: number
  vx: number
  vy: number
  spin: number
  turn: number
  size: number
  color: string
  round: boolean
}

/**
 * Confetti from both bottom corners, on a throwaway canvas that removes itself. Nothing happens
 * when reduced motion is on. No library: this is all it needs.
 */
export function confetti(power: 'medium' | 'big' = 'medium') {
  if (typeof document === 'undefined' || prefersReducedMotion()) return

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = window.innerWidth
  const h = window.innerHeight
  canvas.width = w * dpr
  canvas.height = h * dpr
  canvas.setAttribute('aria-hidden', 'true')
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    zIndex: '60',
  })
  document.body.appendChild(canvas)
  ctx.scale(dpr, dpr)

  const count = power === 'big' ? 170 : 100
  // Taller screens need a stronger throw to reach the upper half.
  const lift = Math.sqrt(h / 800)
  const pieces: Piece[] = Array.from({ length: count }, (_, i) => {
    const left = i % 2 === 0
    const angle = ((left ? -62 : -118) + (Math.random() - 0.5) * 36) * (Math.PI / 180)
    const speed = (power === 'big' ? 15 : 12.5) * lift + Math.random() * 6
    return {
      x: left ? w * 0.08 : w * 0.92,
      y: h + 10,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      spin: Math.random() * Math.PI,
      turn: (Math.random() - 0.5) * 0.35,
      size: 6 + Math.random() * 6,
      color: COLORS[i % COLORS.length],
      round: Math.random() < 0.25,
    }
  })

  const duration = power === 'big' ? 3400 : 2600
  const start = performance.now()
  let last = start

  function frame(now: number) {
    const step = Math.min((now - last) / 16.67, 3) // steady speed whatever the frame rate
    last = now
    const elapsed = now - start
    const fade = Math.max(0, Math.min(1, (duration - elapsed) / 700))
    ctx!.clearRect(0, 0, w, h)
    for (const p of pieces) {
      p.vy += 0.3 * step
      p.vx *= 0.985 ** step
      p.vy *= 0.985 ** step
      p.x += p.vx * step
      p.y += p.vy * step
      p.spin += p.turn * step
      ctx!.save()
      ctx!.globalAlpha = fade
      ctx!.fillStyle = p.color
      ctx!.translate(p.x, p.y)
      ctx!.rotate(p.spin)
      if (p.round) {
        ctx!.beginPath()
        ctx!.arc(0, 0, p.size / 2.6, 0, Math.PI * 2)
        ctx!.fill()
      } else {
        // Squash with the spin so it looks like paper fluttering.
        ctx!.fillRect(-p.size / 2, -p.size / 4, p.size, (p.size / 2) * Math.abs(Math.cos(p.spin * 1.7)) + 1)
      }
      ctx!.restore()
    }
    if (elapsed < duration) requestAnimationFrame(frame)
    else canvas.remove()
  }
  requestAnimationFrame(frame)
}
