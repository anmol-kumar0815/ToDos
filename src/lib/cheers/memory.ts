/**
 * What the cheer messages remember between visits: which lines were used lately (so they don't
 * come back too soon) and which one-off moments have already been celebrated. Kept in
 * localStorage; falls back to memory when storage isn't available (private mode, tests).
 */

const fallback = new Map<string, string>()

function read<T>(key: string, empty: T): T {
  try {
    const raw = globalThis.localStorage?.getItem(key) ?? fallback.get(key)
    return raw ? (JSON.parse(raw) as T) : empty
  } catch {
    return empty
  }
}

function write(key: string, value: unknown) {
  const raw = JSON.stringify(value)
  fallback.set(key, raw)
  try {
    globalThis.localStorage?.setItem(key, raw)
  } catch {
    // Kept in memory for this session only.
  }
}

const RECENT_KEY = 'cheers:recent'
/** About a third of all lines: enough that nothing feels repeated, small enough to always leave choices. */
const RECENT_LIMIT = 120

/** Line ids used lately, most recent last. */
export function recentLines(): string[] {
  return read<string[]>(RECENT_KEY, [])
}

export function rememberLine(id: string) {
  const next = recentLines().filter((x) => x !== id)
  next.push(id)
  write(RECENT_KEY, next.slice(-RECENT_LIMIT))
}

const ANGLES_KEY = 'cheers:angles'

/** The kinds of message picked lately (e.g. "urgent", "evening"), most recent last. */
export function recentAngles(): string[] {
  return read<string[]>(ANGLES_KEY, [])
}

export function rememberAngle(angle: string) {
  write(ANGLES_KEY, [...recentAngles(), angle].slice(-8))
}

const FIRED_LIMIT = 300

/** Moments celebrated once (like "100 tasks"), per person per space. */
function firedKey(scope: string) {
  return `cheers:fired:${scope}`
}

export function hasFired(scope: string, moment: string): boolean {
  return read<string[]>(firedKey(scope), []).includes(moment)
}

export function markFired(scope: string, moment: string) {
  const list = read<string[]>(firedKey(scope), [])
  if (list.includes(moment)) return
  write(firedKey(scope), [...list, moment].slice(-FIRED_LIMIT))
}

/** For tests. */
export function resetCheerMemory() {
  fallback.clear()
  try {
    for (const key of Object.keys(globalThis.localStorage ?? {})) {
      if (key.startsWith('cheers:')) globalThis.localStorage.removeItem(key)
    }
  } catch {
    // Nothing stored.
  }
}
