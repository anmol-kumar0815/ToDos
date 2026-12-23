import { useEffect, useRef } from 'react'
import { useCheers } from '../../components/cheers/cheerContext'
import { confetti } from '../../components/cheers/confetti'
import type { DayTask } from '../../lib/carryover'
import { formatMonthDay } from '../../lib/dates'
import {
  completionCheers,
  partnerCheer,
  partnerDayDoneCheer,
  reactionCheer,
  type CompletionContext,
} from '../../lib/cheers/compose'
import {
  perfectRun,
  personDays,
  streakInfo,
  togetherStreakInfo,
  totalCompleted,
  type HistoryRow,
} from '../../lib/cheers/history'
import { YOU_AND_PARTNER, type People } from '../../lib/people'
import { completion, type Completion } from '../../lib/stats'
import type { Task } from '../../types'
import { REACTIONS, reactionInfo, type Reaction, type ReactionKey } from '../reactions/reactionService'

type Args = {
  /** False in read-only mode: nothing is said. */
  enabled: boolean
  coupleId: string
  userId: string
  partnerId: string | null
  date: string
  today: string
  /** The shown day's tasks, including changes not yet saved. */
  tasks: DayTask[]
  /** When the other person marked the day done, and which day that status was loaded for. */
  partnerDoneAt: string | null | undefined
  partnerDoneLoadedFor: string | null
  /** Completion history for streaks and milestones; null when unavailable. */
  history: HistoryRow[] | null
  /** Reactions on the shown tasks, and the task-id key they were loaded for. */
  reactions: Reaction[]
  reactionsLoadedFor: string | null
  reactionsAvailable: boolean
  people: People
  onReact: (task: Task, key: ReactionKey) => void
}

const ROLL_WINDOW = 10 * 60_000
/** Your ring's color, as on the progress card. */
const YOU = '#2a78d6'

/** How a message refers to the other person mid-sentence. */
export function partnerNameFor(people: People): string {
  return people.partner === YOU_AND_PARTNER.partner ? 'your partner' : people.partner
}

/**
 * Decides when to say something, and says it: when you tick a task, when the other person ticks
 * one or signs off for the day, and when a reaction arrives. Changes that were already there when
 * a day was opened are never announced; only ones that happen while you're looking.
 */
export function useCelebrations(a: Args) {
  const { cheer, celebrate } = useCheers()
  const scope = `${a.coupleId}:${a.userId}`
  const partnerName = partnerNameFor(a.people)
  const partnerInitial = a.people.partner.charAt(0).toUpperCase() || 'P'
  const recent = useRef<number[]>([])

  // The latest reaction handler, for buttons on bubbles that outlive this render.
  const react = useRef(a.onReact)
  useEffect(() => {
    react.current = a.onReact
  })

  /** Call when you tick a task, before the change is applied. */
  function celebrateCompletion(task: Task) {
    if (!a.enabled) return
    const now = new Date()
    recent.current = [...recent.current.filter((t) => now.getTime() - t < ROLL_WINDOW), now.getTime()]

    const mine = a.tasks.filter((t) => t.user_id === a.userId)
    const theirs = a.tasks.filter((t) => t.user_id !== a.userId)
    const before = completion(mine)
    const after = completion(
      mine.map((t) => (t.id === task.id && t.movedTo === null ? { ...t, completed_at: now.toISOString() } : t)),
    )
    const partnerCompletion = a.partnerId ? completion(theirs) : null

    const ctx: CompletionContext = {
      task,
      date: a.date,
      today: a.today,
      now,
      before,
      after,
      streak: null,
      together: null,
      totalCompleted: null,
      perfectRun: null,
      partner: partnerCompletion ? { completion: partnerCompletion, doneForDay: !!a.partnerDoneAt } : null,
      recentCount: recent.current.length,
      partnerName,
    }

    if (a.history) {
      const myBefore = personDays(a.history, a.userId, a.date, before)
      const myAfter = personDays(a.history, a.userId, a.date, after)
      ctx.totalCompleted = { before: totalCompleted(myBefore), after: totalCompleted(myAfter) }
      if (a.date === a.today) {
        ctx.streak = {
          before: streakInfo(myBefore, a.today),
          after: streakInfo(myAfter, a.today),
          hadEarlierDays: [...myBefore].some(([day, c]) => day < a.today && c.completed > 0),
        }
        ctx.perfectRun = perfectRun(myAfter, a.today)
        if (a.partnerId && partnerCompletion) {
          const partnerDays = personDays(a.history, a.partnerId, a.date, partnerCompletion)
          ctx.together = {
            before: togetherStreakInfo(myBefore, partnerDays, a.today),
            after: togetherStreakInfo(myAfter, partnerDays, a.today),
          }
        }
      }
    }

    const cheers = completionCheers(ctx, scope)
    celebrate({
      progress: {
        label: a.date === a.today ? a.people.mine : `${a.people.mine} · ${formatMonthDay(a.date)}`,
        color: YOU,
        from: before,
        to: after,
      },
      messages: cheers.map((c) => ({
        text: c.text,
        tone: c.tone,
        chips: c.chips,
        avatar: { kind: c.tone === 'big' ? 'party' : 'app' },
      })),
      confetti: cheers.some((c) => c.confetti),
    })
  }

  // ─── The other person ticks something off ───────────────────────────────────────────────
  const partnerSeen = useRef<{ date: string; done: Map<string, boolean>; completion: Completion } | null>(null)
  const { enabled, partnerId, date, today, tasks, userId } = a
  useEffect(() => {
    if (!enabled || !partnerId) return
    const theirs = tasks.filter((t) => t.user_id === partnerId)
    const live = theirs.filter((t) => t.movedTo === null)
    const now = completion(theirs)
    const prev = partnerSeen.current
    partnerSeen.current = { date, done: new Map(live.map((t) => [t.id, t.completed_at !== null])), completion: now }
    if (!prev || prev.date !== date || date !== today) return

    // Only tasks seen unfinished before: a task that loads already done isn't news.
    const newlyDone = live.filter((t) => t.completed_at !== null && prev.done.get(t.id) === false)
    if (newlyDone.length === 0) return

    const c = partnerCheer(
      {
        completed: newlyDone.map((t) => t.title),
        partnerBefore: prev.completion,
        partnerAfter: now,
        mine: completion(tasks.filter((t) => t.user_id === userId)),
        date,
        partnerName,
      },
      scope,
    )
    if (!c) return
    const last = newlyDone[newlyDone.length - 1]
    cheer({
      text: c.text,
      tone: c.tone,
      avatar: c.tone === 'big' ? { kind: 'party' } : { kind: 'partner', initial: partnerInitial },
      actions: a.reactionsAvailable
        ? REACTIONS.map((r) => ({
            key: r.key,
            emoji: r.emoji,
            label: `Send a ${r.label.toLowerCase()}`,
            onSelect: () => react.current(last, r.key),
          }))
        : undefined,
    })
    if (c.confetti) confetti('big')
    // Only re-run for new task data; the rest is read fresh when it does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, partnerId, date, today, tasks, userId])

  // ─── The other person calls it a day ────────────────────────────────────────────────────
  const doneSeen = useRef<{ date: string; at: string | null } | null>(null)
  const { partnerDoneAt, partnerDoneLoadedFor } = a
  useEffect(() => {
    if (!enabled || !partnerId || partnerDoneLoadedFor !== date) return
    const at = partnerDoneAt ?? null
    const prev = doneSeen.current
    doneSeen.current = { date, at }
    if (!prev || prev.date !== date || date !== today) return
    if (prev.at === null && at !== null) {
      const c = partnerDayDoneCheer(partnerName)
      if (c) cheer({ text: c.text, avatar: { kind: 'partner', initial: partnerInitial } })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, partnerId, partnerDoneAt, partnerDoneLoadedFor, date, today])

  // ─── A reaction arrives on one of your tasks ────────────────────────────────────────────
  // Per task: which reactions were already there. A task seen for the first time just records
  // its reactions, so opening a day never replays old ones.
  const known = useRef(new Map<string, Set<string>>())
  const { reactions, reactionsLoadedFor } = a
  useEffect(() => {
    if (!enabled || reactionsLoadedFor === null) return
    const ids = reactionsLoadedFor ? reactionsLoadedFor.split(',') : []
    const mine = new Map(tasks.filter((t) => t.user_id === userId).map((t) => [t.id, t]))
    const fresh: Reaction[] = []
    for (const id of ids) {
      const theirs = reactions.filter((r) => r.task_id === id && r.user_id !== userId)
      const seen = known.current.get(id)
      if (!seen) {
        known.current.set(id, new Set(theirs.map((r) => `${r.user_id}:${r.emoji}`)))
        continue
      }
      for (const r of theirs) {
        const key = `${r.user_id}:${r.emoji}`
        if (seen.has(key)) continue
        seen.add(key)
        if (mine.has(id)) fresh.push(r)
      }
    }
    // A burst of reactions gets at most two bubbles.
    for (const r of fresh.slice(-2)) {
      const info = reactionInfo(r.emoji)
      const c = reactionCheer(info, mine.get(r.task_id)!.title, partnerName)
      if (c) cheer({ text: c.text, avatar: { kind: 'emoji', emoji: info.emoji } })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, reactions, reactionsLoadedFor, userId])

  return { celebrateCompletion, partnerName }
}
