import { format, parseISO } from 'date-fns'
import { formatDuration } from '../duration'
import type { Completion } from '../stats'
import type { Priority } from '../../types'
import type { StreakInfo } from './history'
import { hasFired, markFired } from './memory'
import { line, pick, type Candidate, type Vars } from './pick'

export type Tone = 'small' | 'big'

export type Cheer = {
  text: string
  tone: Tone
  /** Little badges under the message, like "🔥 6-day streak". */
  chips?: string[]
  /** Throw confetti with it. */
  confetti?: boolean
}

/** The bits of a task the messages talk about. */
export type CheerTask = {
  title: string
  priority: Priority | null
  duration_minutes: number | null
  created_at: string
  task_date: string
  original_date: string | null
}

export type CompletionContext = {
  task: CheerTask
  /** The day on screen, and the real today (both yyyy-MM-dd). */
  date: string
  today: string
  now: Date
  /** Your list for the day, just before and just after this task was ticked. */
  before: Completion
  after: Completion
  /** Your streak before and after. Null when history isn't available or the day isn't today. */
  streak: { before: StreakInfo; after: StreakInfo; hadEarlierDays: boolean } | null
  together: { before: StreakInfo; after: StreakInfo } | null
  totalCompleted: { before: number; after: number } | null
  perfectRun: { run: number; first: boolean } | null
  /** The other person's day, when there is one. */
  partner: { completion: Completion; doneForDay: boolean } | null
  /** Tasks you've ticked in the last few minutes, this one included. */
  recentCount: number
  /** How to refer to the other person mid-sentence: "your partner", or a name. */
  partnerName: string
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const word = (n: number) => NUMBER_WORDS[n] ?? String(n)

/** The task title in quotes, cut short when long. */
export function quoteTitle(title: string): string {
  const t = title.trim().replace(/\s+/g, ' ')
  return `“${t.length > 42 ? `${t.slice(0, 40).trimEnd()}…` : t}”`
}

const daysText = (n: number) => (n === 1 ? '1 day' : `${n} days`)
const weekdayOf = (date: string) => format(parseISO(date), 'EEEE')

const STREAK_MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 250, 300, 365, 500, 730, 1000]
const TOGETHER_MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365, 500, 730, 1000]
const TOTAL_MILESTONES = [1, 10, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000]

/** The milestone passed going from `before` to `after` completed tasks, if any. */
export function totalMilestone(before: number, after: number): number | null {
  if (after <= before) return null
  const crossed = TOTAL_MILESTONES.filter((m) => before < m && m <= after)
  if (crossed.length) return crossed[crossed.length - 1]
  const thousand = Math.floor(after / 1000) * 1000
  return thousand > 5000 && thousand > before ? thousand : null
}

/** A one-off moment worth more than a regular line, with the key that stops it repeating. */
export type Moment = {
  key: string
  candidates: Candidate[]
  vars?: Vars
}

/** Specific lines for a number when there are some (streak_7), plus the general ones. */
function milestonePools(prefix: string, n: number): Candidate[] {
  return [
    { pool: `${prefix}_${n}`, weight: 3 },
    { pool: `${prefix}_milestone`, weight: 1 },
  ]
}

/** The big moments this completion causes, most important first. */
export function detectMoments(ctx: CompletionContext): Moment[] {
  const moments: Moment[] = []
  const { date, today, before, after, partner } = ctx
  const isToday = date === today
  const reachedAll = after.percent === 100 && before.percent !== 100

  if (isToday && reachedAll) {
    moments.push(
      partner?.completion.percent === 100
        ? { key: `both:${date}`, candidates: [{ pool: 'both_done', weight: 1 }] }
        : { key: `alldone:${date}`, candidates: [{ pool: 'all_done', weight: 1 }] },
    )
  }

  if (isToday && ctx.perfectRun && ctx.perfectRun.run >= 7 && ctx.perfectRun.run % 7 === 0 && reachedAll) {
    moments.push({
      key: `perfect:${date}`,
      candidates: [{ pool: ctx.perfectRun.first ? 'perfect_week_first' : 'perfect_week_again', weight: 1 }],
    })
  }

  const t = ctx.together
  if (t && t.after.current > t.before.current && TOGETHER_MILESTONES.includes(t.after.current)) {
    moments.push({
      key: `together:${t.after.current}:${date}`,
      candidates: milestonePools('together', t.after.current),
      vars: { streak: t.after.current },
    })
  }

  const s = ctx.streak
  if (s && s.after.current > s.before.current) {
    if (STREAK_MILESTONES.includes(s.after.current)) {
      moments.push({
        key: `streak:${s.after.current}:${date}`,
        candidates: milestonePools('streak', s.after.current),
        vars: { streak: s.after.current },
      })
    } else if (s.before.previousBest >= 3 && s.after.current === s.before.previousBest + 1) {
      moments.push({
        key: `best:${date}`,
        candidates: [{ pool: 'best_streak', weight: 1 }],
        vars: { streak: s.after.current, best: s.before.previousBest },
      })
    }
  }

  const totals = ctx.totalCompleted
  const n = totals ? totalMilestone(totals.before, totals.after) : null
  if (n !== null) {
    moments.push({
      key: `total:${n}`,
      candidates: [{ pool: n === 1 ? 'total_first' : 'total_milestone', weight: 1 }],
      vars: { n },
    })
  }

  return moments
}

/** Which kinds of everyday message fit this completion, and how well. */
export function everydayCandidates(ctx: CompletionContext): Candidate[] {
  const { task, date, today, now, before, after } = ctx
  const c: Candidate[] = [{ pool: 'generic', weight: 1 }]

  if (date < today) return [...c, { pool: 'past_day', weight: 5 }]
  if (date > today) return [...c, { pool: 'future_day', weight: 5 }]

  const left = after.total - after.done
  // Reward and motivation in one line, always in the mix.
  c.push({ pool: 'motivational', weight: 2 })
  const firstOfDay = before.done === 0
  if (firstOfDay) {
    const s = ctx.streak
    if (s && s.after.current >= 2) c.push({ pool: 'streak_extended', weight: 6 })
    else if (s && s.after.current === 1 && s.hadEarlierDays) c.push({ pool: 'comeback', weight: 5 })
    else c.push({ pool: 'first_of_day', weight: 4 })
  }
  if (after.total >= 4 && (before.percent ?? 0) < 50 && (after.percent ?? 0) >= 50) {
    c.push({ pool: 'halfway', weight: 4 })
  }
  if (left === 1 && after.total >= 2) c.push({ pool: 'one_left', weight: 4 })
  // "Down to the last three" only sounds right once you're past the middle.
  if (left >= 2 && left <= 3 && (after.percent ?? 0) >= 50) c.push({ pool: 'few_left', weight: 2 })

  if (task.priority === 1) c.push({ pool: 'urgent', weight: 5 })
  if (task.priority === 2) c.push({ pool: 'high', weight: 3 })
  if (task.duration_minutes !== null && task.duration_minutes >= 90) c.push({ pool: 'long_task', weight: 4 })
  if (task.duration_minutes !== null && task.duration_minutes <= 15) c.push({ pool: 'quick_task', weight: 2 })

  const backlog = backlogDays(task)
  if (backlog >= 7) c.push({ pool: 'backlog_ancient', weight: 6 })
  else if (backlog >= 2) c.push({ pool: 'backlog_many', weight: 5 })
  else if (backlog === 1) c.push({ pool: 'backlog_one', weight: 5 })

  if (ctx.recentCount >= 3) c.push({ pool: 'on_a_roll', weight: 4 })
  if (backlog === 0 && now.getTime() - Date.parse(task.created_at) < 10 * 60_000) {
    c.push({ pool: 'quick_turnaround', weight: 3 })
  }

  const hour = now.getHours()
  if (hour >= 5 && hour < 12) c.push({ pool: 'morning', weight: 1.5 })
  else if (hour >= 18 && hour < 23) c.push({ pool: 'evening', weight: 1.5 })
  else if (hour >= 23 || hour < 5) c.push({ pool: 'late_night', weight: 3 })

  const day = parseISO(date).getDay()
  if (day === 0 || day === 6) c.push({ pool: 'weekend', weight: 1.2 })
  if (day === 1) c.push({ pool: 'monday', weight: 1.2 })
  if (day === 5) c.push({ pool: 'friday', weight: 1.2 })

  const p = ctx.partner
  if (p && (p.doneForDay || p.completion.percent === 100) && after.percent !== 100) {
    c.push({ pool: 'partner_done', weight: 2 })
  }
  return c
}

function backlogDays(task: CheerTask): number {
  if (!task.original_date || task.original_date >= task.task_date) return 0
  return Math.round((Date.parse(task.task_date) - Date.parse(task.original_date)) / 86_400_000)
}

const PROGRESS_POOLS = new Set(['halfway', 'one_left', 'few_left', 'streak_extended'])

/** Kinds of message that already point you forward on their own. */
const SELF_MOTIVATING = new Set(['motivational', 'halfway', 'one_left', 'few_left'])

/** A line that already pushes forward ("Keep going", "Finish strong") doesn't get another push. */
const PUSHY = /\b(keep|next|onward|don't stop|got this|finish strong|go again|to go|your turn|catch up|tomorrow)\b/i

/** A line telling you to rest shouldn't be followed by "three more, go!". */
const RESTFUL = /\b(break|rest|sleep|bed|snack|stretch)\b/i

/** Adds a motivational follow-up to a rewarding line, some of the time. */
function withPush(text: string, candidates: Candidate[], vars: Vars, rng: () => number, chance: number): string {
  if (PUSHY.test(text) || RESTFUL.test(text) || rng() >= chance) return text
  const push = pick(candidates, vars, rng, { trackAngle: false })
  return push ? `${text} ${push.text}` : text
}

/** Which follow-up pushes fit after an everyday line. */
function pushCandidates(ctx: CompletionContext, pool: string): Candidate[] {
  const left = ctx.after.total - ctx.after.done
  const hour = ctx.now.getHours()
  const c: Candidate[] = [{ pool: left === 1 ? 'push_one' : 'push_some', weight: 4 }]
  if (left >= 2 && hour >= 5 && hour < 12) c.push({ pool: 'push_morning', weight: 1.5 })
  if (hour >= 18 || hour < 5) c.push({ pool: 'push_evening', weight: 1.5 })
  const s = ctx.streak
  if (s && s.after.current > s.before.current && s.after.current >= 2) {
    // A line about the streak is best followed by a nudge to keep it going.
    c.push({ pool: 'push_streak', weight: pool === 'streak_extended' ? 8 : 2 })
  }
  return c
}

function completionVars(ctx: CompletionContext): Vars {
  const left = ctx.after.total - ctx.after.done
  const backlog = backlogDays(ctx.task)
  return {
    task: quoteTitle(ctx.task.title),
    done: ctx.after.done,
    total: ctx.after.total,
    left: left > 0 ? word(left) : undefined,
    streak: ctx.streak && ctx.streak.after.current >= 2 ? ctx.streak.after.current : undefined,
    next: ctx.streak && ctx.streak.after.current >= 2 ? ctx.streak.after.current + 1 : undefined,
    days: backlog > 0 ? daysText(backlog) : undefined,
    duration: ctx.task.duration_minutes ? formatDuration(ctx.task.duration_minutes) : undefined,
    partner: ctx.partner ? ctx.partnerName : undefined,
    weekday: weekdayOf(ctx.date),
    dayName: weekdayOf(ctx.date),
    roll: ctx.recentCount >= 3 ? word(ctx.recentCount) : undefined,
  }
}

/** Badges that ride along with an everyday message (minus what the line already says). */
function chipsFor(ctx: CompletionContext, pool: string): string[] {
  const chips: string[] = []
  const s = ctx.streak
  if (s && s.after.current > s.before.current && s.after.current >= 2 && pool !== 'streak_extended') {
    chips.push(`🔥 ${s.after.current}-day streak`)
  }
  const t = ctx.together
  if (t && t.after.current > t.before.current && t.after.current >= 2) {
    chips.push(`❤️ ${t.after.current} days together`)
  }
  return chips
}

/**
 * What to say when you tick a task. Big moments (all done, milestones) take over from the
 * everyday line; each is only ever celebrated once (`scope` is per person per space).
 */
export function completionCheers(ctx: CompletionContext, scope: string, rng: () => number = Math.random): Cheer[] {
  const vars = completionVars(ctx)
  const cheers: Cheer[] = []
  let followUp: string | null = null

  for (const moment of detectMoments(ctx)) {
    if (hasFired(scope, moment.key)) {
      // Cleared the list again after adding more: still worth a word, just not a party.
      if (moment.key.startsWith('alldone:') || moment.key.startsWith('both:')) {
        const text = line('all_done_again', vars, rng)
        if (text) cheers.push({ text, tone: 'small' })
      }
      continue
    }
    markFired(scope, moment.key)
    // Both done counts as you being all done too.
    if (moment.key.startsWith('both:')) markFired(scope, `alldone:${ctx.date}`)
    const picked = pick(moment.candidates, { ...vars, ...moment.vars }, rng)
    if (picked) {
      const first = !cheers.some((c) => c.tone === 'big')
      // The first big moment also looks ahead: to tomorrow after a full day, or to the next milestone.
      if (first) followUp = /^(alldone|both|perfect):/.test(moment.key) ? 'push_after_done' : 'push_after_milestone'
      const text = first && followUp ? withPush(picked.text, [{ pool: followUp, weight: 1 }], vars, rng, 0.7) : picked.text
      cheers.push({ text, tone: 'big', confetti: first })
    }
    if (cheers.filter((c) => c.tone === 'big').length >= 2) break
  }
  if (cheers.length > 0) return cheers

  const picked = pick(everydayCandidates(ctx), vars, rng)
  if (!picked) return []
  let text = picked.text
  const left = ctx.after.total - ctx.after.done
  if (ctx.date === ctx.today && left > 0) {
    if (!SELF_MOTIVATING.has(picked.pool)) {
      // Reward first, then a nudge forward, like a friend would ("…Ride this momentum.").
      text = withPush(text, pushCandidates(ctx, picked.pool), vars, rng, 0.8)
    } else if (!PROGRESS_POOLS.has(picked.pool) && rng() < 0.3) {
      // Already motivating; sometimes add where you stand ("…Two to go.").
      const tail = line(left === 1 ? 'tail_one' : 'tail_some', vars, rng)
      if (tail) text = `${text} ${tail}`
    }
  }
  const chips = chipsFor(ctx, picked.pool)
  return [{ text, tone: 'small', ...(chips.length ? { chips } : {}) }]
}

export type PartnerUpdate = {
  /** Titles of the other person's tasks that just got ticked. */
  completed: string[]
  partnerBefore: Completion
  partnerAfter: Completion
  mine: Completion
  date: string
  partnerName: string
}

/** What to say when the other person ticks something off. */
export function partnerCheer(u: PartnerUpdate, scope: string, rng: () => number = Math.random): Cheer | null {
  const vars: Vars = {
    partner: u.partnerName,
    task: u.completed.length ? quoteTitle(u.completed[u.completed.length - 1]) : undefined,
    n: word(u.completed.length),
  }
  const reachedAll = u.partnerAfter.percent === 100 && u.partnerBefore.percent !== 100
  // With tasks of your own still open, their progress is a nudge for you too.
  // Not after a line that already asks something ("Send some love?"): one question is enough.
  const nudge = (text: string) =>
    u.mine.total > u.mine.done && !text.endsWith('?')
      ? withPush(text, [{ pool: 'push_partner', weight: 1 }], vars, rng, 0.5)
      : text

  if (reachedAll && u.mine.percent === 100 && !hasFired(scope, `both:${u.date}`)) {
    markFired(scope, `both:${u.date}`)
    const text = line('both_done_by_partner', vars, rng)
    return text ? { text, tone: 'big', confetti: true } : null
  }
  if (reachedAll && !hasFired(scope, `partner-alldone:${u.date}`)) {
    markFired(scope, `partner-alldone:${u.date}`)
    const text = line('partner_all_done', vars, rng)
    if (text) return { text: nudge(text), tone: 'small' }
  }
  const text = line(u.completed.length > 1 ? 'partner_completed_many' : 'partner_completed', vars, rng)
  return text ? { text: nudge(text), tone: 'small' } : null
}

export function partnerDayDoneCheer(partnerName: string, rng?: () => number): Cheer | null {
  const text = line('partner_day_done', { partner: partnerName }, rng)
  return text ? { text, tone: 'small' } : null
}

export function reactionCheer(
  reaction: { key: string; emoji: string },
  taskTitle: string,
  partnerName: string,
  rng: () => number = Math.random,
): Cheer | null {
  const picked = pick(
    [
      { pool: 'reaction_received', weight: 2 },
      { pool: `reaction_${reaction.key}`, weight: 1 },
    ],
    { partner: partnerName, emoji: reaction.emoji, task: quoteTitle(taskTitle) },
    rng,
  )
  if (!picked) return null
  return { text: withPush(picked.text, [{ pool: 'push_reaction', weight: 1 }], {}, rng, 0.5), tone: 'small' }
}

/** The headline of the end-of-day recap, matched to how the day went. */
export function recapHeadline(c: Completion, date: string, rng?: () => number): string {
  const pool =
    c.total === 0
      ? 'recap_empty'
      : c.done === c.total
        ? 'recap_perfect'
        : c.done === 0
          ? 'recap_zero'
          : (c.percent ?? 0) >= 75
            ? 'recap_great'
            : (c.percent ?? 0) >= 40
              ? 'recap_decent'
              : 'recap_light'
  return line(pool, { weekday: weekdayOf(date) }, rng) ?? ''
}

/** A forward-looking line for the recap: do it again, finish the rest, or start fresh. */
export function recapPush(c: Completion, rng?: () => number): string {
  const bucket = recapBucket(c)
  const pool =
    bucket === 'perfect' ? 'recap_push_perfect' : bucket === 'great' || bucket === 'decent' ? 'recap_push_good' : 'recap_push_light'
  return line(pool, {}, rng) ?? ''
}

/** How the recap mentions the other person, or null to leave them out. */
export function recapPartnerLine(
  partner: { completion: Completion; doneForDay: boolean } | null,
  mine: Completion,
  partnerName: string,
  rng?: () => number,
): string | null {
  if (!partner) return null
  const vars = { partner: partnerName }
  if (partner.completion.percent === 100 && mine.percent === 100) return line('recap_both_done', vars, rng)
  if (partner.doneForDay) return line('recap_partner_done', vars, rng)
  if (partner.completion.total > 0) return line('recap_partner_going', vars, rng)
  return null
}

/** Which bucket the recap headline comes from, so it can be re-picked when that changes. */
export function recapBucket(c: Completion): string {
  if (c.total === 0) return 'empty'
  if (c.done === c.total) return 'perfect'
  if (c.done === 0) return 'zero'
  const p = c.percent ?? 0
  return p >= 75 ? 'great' : p >= 40 ? 'decent' : 'light'
}
