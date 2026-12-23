import { beforeEach, describe, expect, it } from 'vitest'
import type { Completion } from '../stats'
import {
  completionCheers,
  detectMoments,
  everydayCandidates,
  partnerCheer,
  quoteTitle,
  reactionCheer,
  recapHeadline,
  recapPush,
  totalMilestone,
  type CompletionContext,
} from './compose'
import { perfectRun, personDays, streakInfo, togetherStreakInfo, totalCompleted, type HistoryRow } from './history'
import { LINES } from './lines'
import { resetCheerMemory } from './memory'
import { canFill, fill, pick } from './pick'

beforeEach(() => resetCheerMemory())

const c = (done: number, total: number): Completion => ({
  done,
  total,
  percent: total === 0 ? null : (done / total) * 100,
})

/** Every placeholder any line uses, filled. */
const ALL_VARS = {
  task: '“Call mom”',
  done: 3,
  total: 5,
  left: 'two',
  streak: 6,
  next: 7,
  best: 5,
  days: '3 days',
  duration: '1h 30m',
  partner: 'your partner',
  weekday: 'Wednesday',
  dayName: 'Tuesday',
  roll: 'three',
  n: 100,
  emoji: '🙌',
}

describe('lines', () => {
  it('every line fills completely, with no leftover or empty placeholders', () => {
    for (const [pool, lines] of Object.entries(LINES)) {
      expect(lines.length, pool).toBeGreaterThan(0)
      for (const line of lines) {
        expect(canFill(line, ALL_VARS), `${pool}: ${line}`).toBe(true)
        const text = fill(line, ALL_VARS)
        expect(text, `${pool}: ${line}`).not.toMatch(/[{}]|undefined|null/)
        expect(text.trim()).toBe(text)
      }
    }
  })

  it('has no duplicate lines within a pool', () => {
    for (const [pool, lines] of Object.entries(LINES)) {
      expect(new Set(lines).size, pool).toBe(lines.length)
    }
  })

  it('capitalises a placeholder written with a capital', () => {
    expect(fill('{Partner} just finished.', { partner: 'your partner' })).toBe('Your partner just finished.')
  })
})

describe('pick', () => {
  it('never repeats a line until the whole pool has been used', () => {
    const size = LINES.generic.length
    const seen = new Set<string>()
    for (let i = 0; i < size; i++) {
      const text = pick([{ pool: 'generic', weight: 1 }], ALL_VARS)!.text
      expect(seen.has(text), text).toBe(false)
      seen.add(text)
    }
  })

  it('after a full cycle, brings back the line shown longest ago first', () => {
    const pool = 'tail_one'
    const first = pick([{ pool, weight: 1 }], ALL_VARS)!.text
    for (let i = 1; i < LINES[pool].length; i++) pick([{ pool, weight: 1 }], ALL_VARS)
    expect(pick([{ pool, weight: 1 }], ALL_VARS)!.text).toBe(first)
  })

  it('skips lines whose placeholders it cannot fill', () => {
    for (let i = 0; i < 20; i++) {
      const text = pick([{ pool: 'backlog_many', weight: 1 }], { task: '“x”' })!.text
      expect(text).not.toMatch(/\{/)
    }
  })

  it('rarely says the same kind of thing twice in a row', () => {
    let rng = 0.123
    const next = () => (rng = (rng * 9301 + 49297) % 233280 / 233280)
    let repeats = 0
    let last = ''
    for (let i = 0; i < 200; i++) {
      const { pool } = pick(
        [
          { pool: 'urgent', weight: 1 },
          { pool: 'morning', weight: 1 },
          { pool: 'generic', weight: 1 },
        ],
        ALL_VARS,
        next,
      )!
      if (pool === last) repeats++
      last = pool
    }
    // Without the penalty a third of picks would repeat the previous kind.
    expect(repeats).toBeLessThan(30)
  })
})

describe('quoteTitle', () => {
  it('quotes and shortens long titles', () => {
    expect(quoteTitle('Gym')).toBe('“Gym”')
    const long = quoteTitle('a'.repeat(60))
    expect(long.length).toBeLessThanOrEqual(43)
    expect(long.endsWith('…”')).toBe(true)
  })
})

function ctx(over: Partial<CompletionContext> = {}): CompletionContext {
  return {
    task: {
      title: 'Gym',
      priority: null,
      duration_minutes: null,
      created_at: '2026-12-23T06:00:00Z',
      task_date: '2026-12-23',
      original_date: null,
    },
    date: '2026-12-23',
    today: '2026-12-23',
    now: new Date('2026-12-23T14:00:00'),
    before: c(1, 4),
    after: c(2, 4),
    streak: null,
    together: null,
    totalCompleted: null,
    perfectRun: null,
    partner: null,
    recentCount: 1,
    partnerName: 'your partner',
    ...over,
  }
}

const info = (current: number, best = current, previousBest = 0) => ({ current, best, previousBest })

describe('detectMoments', () => {
  it('celebrates finishing the list, or both lists', () => {
    expect(detectMoments(ctx({ before: c(3, 4), after: c(4, 4) })).map((m) => m.key)).toEqual(['alldone:2026-12-23'])
    const both = ctx({ before: c(3, 4), after: c(4, 4), partner: { completion: c(2, 2), doneForDay: false } })
    expect(detectMoments(both).map((m) => m.key)).toEqual(['both:2026-12-23'])
  })

  it('only counts finishing today as a big moment', () => {
    expect(detectMoments(ctx({ date: '2026-12-20', before: c(3, 4), after: c(4, 4) }))).toEqual([])
  })

  it('celebrates streak milestones, and a new best only on the day it is beaten', () => {
    const at7 = ctx({ streak: { before: info(6), after: info(7), hadEarlierDays: true } })
    expect(detectMoments(at7).map((m) => m.key)).toEqual(['streak:7:2026-12-23'])

    const beat = ctx({ streak: { before: info(5, 5, 5), after: info(6, 6, 5), hadEarlierDays: true } })
    expect(detectMoments(beat).map((m) => m.key)).toEqual(['best:2026-12-23'])

    // Already past the old record: no new-best party every day after.
    const past = ctx({ streak: { before: info(8, 8, 5), after: info(9, 9, 5), hadEarlierDays: true } })
    expect(detectMoments(past)).toEqual([])
  })

  it('celebrates together milestones, task totals and perfect weeks', () => {
    const together = ctx({ together: { before: info(29), after: info(30) } })
    expect(detectMoments(together).map((m) => m.key)).toEqual(['together:30:2026-12-23'])

    expect(detectMoments(ctx({ totalCompleted: { before: 99, after: 100 } })).map((m) => m.key)).toEqual(['total:100'])

    const week = ctx({ before: c(1, 2), after: c(2, 2), perfectRun: { run: 7, first: true } })
    expect(detectMoments(week).map((m) => m.key)).toEqual(['alldone:2026-12-23', 'perfect:2026-12-23'])
  })
})

describe('completionCheers', () => {
  it('throws a party once, then just says a word if the list is cleared again', () => {
    const done = ctx({ before: c(3, 4), after: c(4, 4) })
    const first = completionCheers(done, 'scope')
    expect(first).toHaveLength(1)
    expect(first[0]).toMatchObject({ tone: 'big', confetti: true })
    // A big moment, sometimes followed by a look ahead to tomorrow.
    expect(LINES.all_done.some((l) => first[0].text.startsWith(fill(l, { total: 4 })))).toBe(true)

    const again = completionCheers(done, 'scope')
    expect(again).toHaveLength(1)
    expect(again[0].tone).toBe('small')
  })

  it('shows the streak as a badge when the line itself does not mention it', () => {
    for (let i = 0; i < 15; i++) {
      resetCheerMemory()
      const [cheer] = completionCheers(
        ctx({ before: c(0, 4), after: c(1, 4), streak: { before: info(4), after: info(5), hadEarlierDays: true } }),
        'scope',
      )
      const mentions = /\b5\b/.test(cheer.text)
      expect(mentions || cheer.chips?.includes('🔥 5-day streak')).toBe(true)
    }
  })
})

describe('motivation', () => {
  const zero = () => 0

  it('follows a rewarding line with a push forward', () => {
    const [cheer] = completionCheers(ctx(), 'scope', zero)
    const reward = fill(LINES.generic[0], { task: '“Gym”' })
    expect(cheer.text.startsWith(`${reward} `)).toBe(true)
    const push = cheer.text.slice(reward.length + 1)
    expect(LINES.push_some.map((l) => fill(l, { left: 'two' }))).toContain(push)
  })

  it('looks ahead to tomorrow after a full day', () => {
    const [cheer] = completionCheers(ctx({ before: c(3, 4), after: c(4, 4) }), 'scope', zero)
    expect(LINES.push_after_done.some((l) => cheer.text.endsWith(l))).toBe(true)
  })

  it('does not push twice when the line already does', () => {
    // "…sent you ❤️ for…" gets a push; a line like "Keep going." would not.
    const cheer = reactionCheer({ key: 'heart', emoji: '❤️' }, 'Gym', 'your partner', zero)!
    expect(LINES.push_reaction.some((l) => cheer.text.endsWith(l))).toBe(true)
    for (let i = 0; i < 30; i++) {
      const { text } = completionCheers(ctx({ before: c(2, 4), after: c(3, 4) }), 's' + i)[0]
      expect(text.match(/\bkeep\b/gi)?.length ?? 0, text).toBeLessThanOrEqual(1)
    }
  })

  it('never pushes after telling you to rest', () => {
    const late = ctx({ now: new Date('2026-12-23T23:40:00'), before: c(1, 4), after: c(2, 4) })
    const pushes = Object.entries(LINES)
      .filter(([pool]) => pool.startsWith('push_'))
      .flatMap(([, lines]) => lines.map((l) => fill(l, { left: 'two', next: 7 })))
    for (let i = 0; i < 40; i++) {
      const { text } = completionCheers(late, 's' + i)[0]
      if (/\b(break|rest|sleep|bed|snack|stretch)\b/i.test(text)) {
        expect(pushes.some((p) => text.endsWith(` ${p}`)), text).toBe(false)
      }
    }
  })

  it('gives the recap a line about tomorrow that fits the day', () => {
    expect(LINES.recap_push_perfect).toContain(recapPush(c(3, 3)))
    expect(LINES.recap_push_light).toContain(recapPush(c(0, 3)))
  })
})

describe('everydayCandidates', () => {
  const pools = (x: CompletionContext) => everydayCandidates(x).map((p) => p.pool)

  it('reads the situation', () => {
    expect(pools(ctx({ task: { ...ctx().task, priority: 1 } }))).toContain('urgent')
    expect(pools(ctx({ task: { ...ctx().task, original_date: '2026-12-13' } }))).toContain('backlog_ancient')
    expect(pools(ctx({ task: { ...ctx().task, original_date: '2026-12-22' } }))).toContain('backlog_one')
    expect(pools(ctx({ now: new Date('2026-12-23T23:30:00') }))).toContain('late_night')
    expect(pools(ctx({ recentCount: 4 }))).toContain('on_a_roll')
    expect(pools(ctx({ before: c(2, 4), after: c(3, 4) }))).toContain('one_left')
    expect(pools(ctx({ before: c(0, 4), after: c(1, 4) }))).toContain('first_of_day')
    expect(pools(ctx({ date: '2026-12-22' }))).toContain('past_day')
  })

  it('welcomes you back after a missed day', () => {
    const back = ctx({ before: c(0, 3), after: c(1, 3), streak: { before: info(0, 4, 4), after: info(1, 4, 4), hadEarlierDays: true } })
    expect(pools(back)).toContain('comeback')
  })
})

describe('partnerCheer', () => {
  it('celebrates both lists clear when the other person finishes last', () => {
    const cheer = partnerCheer(
      { completed: ['Gym'], partnerBefore: c(2, 3), partnerAfter: c(3, 3), mine: c(2, 2), date: '2026-12-23', partnerName: 'your partner' },
      'scope',
    )
    expect(cheer).toMatchObject({ tone: 'big', confetti: true })
  })

  it('mentions the task they finished', () => {
    const cheer = partnerCheer(
      { completed: ['Gym'], partnerBefore: c(0, 3), partnerAfter: c(1, 3), mine: c(0, 2), date: '2026-12-23', partnerName: 'your partner' },
      'scope',
    )!
    expect(cheer.tone).toBe('small')
    expect(cheer.text).toMatch(/your partner|Your partner/)
  })
})

describe('recapHeadline', () => {
  it('matches the line to how the day went', () => {
    expect(LINES.recap_perfect.map((l) => fill(l, { weekday: 'Wednesday' }))).toContain(recapHeadline(c(3, 3), '2026-12-23'))
    expect(LINES.recap_zero).toContain(recapHeadline(c(0, 3), '2026-12-23'))
  })
})

describe('totalMilestone', () => {
  it('finds the milestone crossed', () => {
    expect(totalMilestone(0, 1)).toBe(1)
    expect(totalMilestone(9, 10)).toBe(10)
    expect(totalMilestone(10, 11)).toBeNull()
    expect(totalMilestone(5999, 6000)).toBe(6000)
    expect(totalMilestone(5, 5)).toBeNull()
  })
})

describe('history', () => {
  const row = (day: string, completed: number, total = completed, user_id = 'me'): HistoryRow => ({
    user_id,
    day,
    total,
    completed,
  })

  it('uses live counts for the day on screen', () => {
    const days = personDays([row('2026-12-22', 2), row('2026-12-23', 0, 3)], 'me', '2026-12-23', c(1, 3))
    expect(days.get('2026-12-23')).toEqual({ total: 3, completed: 1 })
    expect(totalCompleted(days)).toBe(3)
  })

  it('tracks the current streak and the best before it', () => {
    const rows = [
      row('2026-12-01', 1), row('2026-12-02', 1), row('2026-12-03', 1), row('2026-12-04', 1),
      row('2026-12-21', 1), row('2026-12-22', 1),
    ]
    // Today has nothing done yet: the streak through yesterday still stands.
    const before = streakInfo(personDays(rows, 'me', '2026-12-23', c(0, 2)), '2026-12-23')
    expect(before).toEqual({ current: 2, best: 4, previousBest: 4 })
    const after = streakInfo(personDays(rows, 'me', '2026-12-23', c(1, 2)), '2026-12-23')
    expect(after.current).toBe(3)
  })

  it('counts together days only when both completed something', () => {
    const rows = [row('2026-12-22', 1), row('2026-12-22', 1, 1, 'them'), row('2026-12-21', 1)]
    const mine = personDays(rows, 'me', '2026-12-23', c(1, 1))
    const theirs = personDays(rows, 'them', '2026-12-23', c(1, 1))
    expect(togetherStreakInfo(mine, theirs, '2026-12-23').current).toBe(2)
  })

  it('finds perfect runs and whether one has reached a week before', () => {
    const days = Array.from({ length: 7 }, (_, i) => row(`2026-12-${17 + i}`, 2))
    expect(perfectRun(personDays(days, 'me', 'x', c(0, 0)), '2026-12-23')).toEqual({ run: 7, first: true })

    const earlier = Array.from({ length: 7 }, (_, i) => row(`2026-12-0${1 + i}`, 1))
    const both = personDays([...earlier, ...days], 'me', 'x', c(0, 0))
    expect(perfectRun(both, '2026-12-23')).toEqual({ run: 7, first: false })

    // An unfinished task breaks the run.
    const broken = personDays([...days, row('2026-12-20', 1, 2)], 'me', 'x', c(0, 0))
    expect(perfectRun(broken, '2026-12-23').run).toBe(3)
  })
})
