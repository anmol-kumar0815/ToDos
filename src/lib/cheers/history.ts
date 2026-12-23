import { shiftDate } from '../dates'
import type { Completion, Streak } from '../stats'

/** One row of the completion_history RPC: one person's tasks on one day. */
export type HistoryRow = { user_id: string; day: string; total: number; completed: number }

export type DayCount = { total: number; completed: number }

/**
 * One person's tasks per day. The day on screen uses its live counts instead of the stored
 * ones, so this reflects a change the moment it's made (and the "before" state just before it).
 */
export function personDays(
  rows: HistoryRow[],
  userId: string,
  liveDate: string,
  live: Completion,
): Map<string, DayCount> {
  const days = new Map<string, DayCount>()
  for (const row of rows) {
    if (row.user_id === userId && row.day !== liveDate) {
      days.set(row.day, { total: row.total, completed: row.completed })
    }
  }
  if (live.total > 0) days.set(liveDate, { total: live.total, completed: live.done })
  return days
}

/** Days up to `today` with at least one completed task, oldest first. */
function countingDays(days: Map<string, DayCount>, today: string): string[] {
  return [...days]
    .filter(([day, c]) => day <= today && c.completed > 0)
    .map(([day]) => day)
    .sort()
}

/** Runs of consecutive dates, as [first, last, length]. `dates` must be sorted. */
function runs(dates: string[]): [string, string, number][] {
  const out: [string, string, number][] = []
  for (const date of dates) {
    const last = out[out.length - 1]
    if (last && shiftDate(last[1], 1) === date) {
      last[1] = date
      last[2]++
    } else {
      out.push([date, date, 1])
    }
  }
  return out
}

export type StreakInfo = Streak & {
  /** The longest run before the current one; beating it is a new personal best. */
  previousBest: number
}

/** Same rules as stats.streakFromDates: today, while it has nothing done, doesn't break the streak. */
export function streakInfo(days: Map<string, DayCount>, today: string): StreakInfo {
  const all = runs(countingDays(days, today))
  const yesterday = shiftDate(today, -1)
  const last = all[all.length - 1]
  const ongoing = last && (last[1] === today || last[1] === yesterday) ? last : null
  const earlier = ongoing ? all.slice(0, -1) : all
  const best = Math.max(0, ...all.map((r) => r[2]))
  return {
    current: ongoing ? ongoing[2] : 0,
    best,
    previousBest: Math.max(0, ...earlier.map((r) => r[2])),
  }
}

/** The shared streak: days on which both people completed something. */
export function togetherStreakInfo(
  a: Map<string, DayCount>,
  b: Map<string, DayCount>,
  today: string,
): StreakInfo {
  const both = new Map<string, DayCount>()
  for (const [day, c] of a) {
    const other = b.get(day)
    if (other && c.completed > 0 && other.completed > 0) both.set(day, { total: 1, completed: 1 })
  }
  return streakInfo(both, today)
}

/** Every task this person has completed, all time. */
export function totalCompleted(days: Map<string, DayCount>): number {
  let n = 0
  for (const c of days.values()) n += c.completed
  return n
}

const isPerfect = (c: DayCount | undefined) => !!c && c.total > 0 && c.completed === c.total

/**
 * How many days in a row, ending today, every planned task was done (a day with nothing planned
 * breaks it), and whether this is the first time such a run has reached a full week.
 */
export function perfectRun(days: Map<string, DayCount>, today: string): { run: number; first: boolean } {
  let run = 0
  for (let d = today; isPerfect(days.get(d)); d = shiftDate(d, -1)) run++
  const runStart = shiftDate(today, -run + 1)
  const earlierPerfect = [...days]
    .filter(([day, c]) => day < runStart && isPerfect(c))
    .map(([day]) => day)
    .sort()
  const longestEarlier = Math.max(0, ...runs(earlierPerfect).map((r) => r[2]))
  return { run, first: longestEarlier < 7 }
}
