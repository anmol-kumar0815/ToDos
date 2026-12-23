import { LINES } from './lines'
import { recentAngles, recentLines, rememberAngle, rememberLine } from './memory'

export type Vars = Record<string, string | number | undefined>

/** A kind of message that fits the moment, and how strongly it fits. */
export type Candidate = { pool: string; weight: number }

const PLACEHOLDER = /\{(\w+)\}/g

function lookup(vars: Vars, key: string): string | undefined {
  const direct = vars[key]
  if (direct !== undefined) return String(direct)
  // {Partner} → vars.partner with a capital first letter.
  const lower = key[0].toLowerCase() + key.slice(1)
  const value = lower === key ? undefined : vars[lower]
  if (value === undefined) return undefined
  const s = String(value)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function canFill(line: string, vars: Vars): boolean {
  for (const [, key] of line.matchAll(PLACEHOLDER)) {
    if (lookup(vars, key) === undefined) return false
  }
  return true
}

export function fill(line: string, vars: Vars): string {
  return line.replace(PLACEHOLDER, (_, key: string) => lookup(vars, key) ?? '')
}

function weighted<T>(items: { item: T; weight: number }[], rng: () => number): T {
  const total = items.reduce((n, x) => n + x.weight, 0)
  let r = rng() * total
  for (const x of items) {
    r -= x.weight
    if (r < 0) return x.item
  }
  return items[items.length - 1].item
}

/**
 * Picks a line for the moment, so it never feels canned:
 * 1. choose among the kinds of message that fit, by weight, but rarely the kind used last;
 * 2. within it, choose a line not shown recently (or, if all were, the one shown longest ago).
 * What was picked is remembered across visits.
 */
export function pick(
  candidates: Candidate[],
  vars: Vars,
  rng: () => number = Math.random,
  /** Off for follow-ups, so they don't crowd out the main kinds of message in the history. */
  { trackAngle = true }: { trackAngle?: boolean } = {},
): { text: string; pool: string } | null {
  const recent = recentLines()
  const angles = recentAngles()

  const usable = candidates
    .filter((c) => c.weight > 0 && LINES[c.pool])
    .map((c) => ({
      ...c,
      lines: LINES[c.pool]
        .map((line, i) => ({ line, id: `${c.pool}:${i}` }))
        .filter((l) => canFill(l.line, vars)),
    }))
    .filter((c) => c.lines.length > 0)
  if (usable.length === 0) return null

  const chosen = weighted(
    usable.map((c) => {
      const at = angles.lastIndexOf(c.pool)
      const ago = at === -1 ? Infinity : angles.length - at
      const penalty = ago === 1 ? 0.15 : ago <= 3 ? 0.45 : 1
      return { item: c, weight: c.weight * penalty }
    }),
    rng,
  )

  const fresh = chosen.lines.filter((l) => !recent.includes(l.id))
  const line =
    fresh.length > 0
      ? fresh[Math.floor(rng() * fresh.length)]
      : [...chosen.lines].sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id))[0]

  rememberLine(line.id)
  if (trackAngle) rememberAngle(chosen.pool)
  return { text: fill(line.line, vars), pool: chosen.pool }
}

/** Shorthand for a single kind of message. */
export function line(pool: string, vars: Vars = {}, rng?: () => number): string | null {
  return pick([{ pool, weight: 1 }], vars, rng, { trackAngle: false })?.text ?? null
}
