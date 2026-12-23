import { format, parseISO } from 'date-fns'
import { Clock, Flame, History, ListChecks, Sparkles, X, Zap, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { backlogFrom, type DayTask } from '../lib/carryover'
import { recapHeadline, recapPartnerLine, recapPush } from '../lib/cheers/compose'
import { formatDuration } from '../lib/duration'
import { completion, type Completion } from '../lib/stats'
import { Card } from './ui'

type Props = {
  date: string
  /** Your tasks for the day. */
  tasks: DayTask[]
  /** Your current streak, when it's known and the day is today. */
  streak: number | null
  partner: { completion: Completion; doneForDay: boolean } | null
  partnerName: string
  onClose: () => void
}

/** How the day went, shown after "I'm done for today". */
export function DayRecap({ date, tasks, streak, partner, partnerName, onClose }: Props) {
  const c = completion(tasks)
  // Picked once, so the words don't change under you while it's open.
  const [headline] = useState(() => recapHeadline(c, date))
  const [push] = useState(() => recapPush(c))
  const [partnerLine] = useState(() => recapPartnerLine(partner, c, partnerName))

  const done = tasks.filter((t) => t.completed_at !== null)
  const minutes = done.reduce((n, t) => n + (t.duration_minutes ?? 0), 0)
  const important = done.filter((t) => t.priority !== null && t.priority <= 2).length
  const fromBacklog = done.filter((t) => backlogFrom(t) !== null).length

  const stats: { icon: LucideIcon; value: string; label: string }[] = [
    { icon: ListChecks, value: `${c.done}/${c.total}`, label: 'tasks done' },
  ]
  if (minutes > 0) stats.push({ icon: Clock, value: formatDuration(minutes), label: 'of planned work' })
  if (important > 0) {
    stats.push({ icon: Zap, value: String(important), label: important === 1 ? 'important one cleared' : 'important ones cleared' })
  }
  if (fromBacklog > 0) stats.push({ icon: History, value: String(fromBacklog), label: 'from the backlog' })
  if (streak !== null && streak > 0) {
    stats.push({ icon: Flame, value: String(streak), label: streak === 1 ? 'day streak' : 'days in a row' })
  }

  return (
    <Card className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full bg-linear-to-br from-indigo-400/25 to-pink-400/25 blur-2xl"
      />
      <button
        type="button"
        aria-label="Close recap"
        onClick={onClose}
        className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-900/5 hover:text-slate-600"
      >
        <X size={16} />
      </button>
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-indigo-600">
        <Sparkles size={13} aria-hidden /> Your {format(parseISO(date), 'EEEE')}
      </p>
      <h3 className="mt-1 pr-8 text-xl font-bold tracking-tight text-balance">{headline}</h3>
      {push && <p className="mt-1 text-sm font-medium text-indigo-700">{push}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {stats.map((s, i) => (
          <div
            key={s.label}
            className="animate-fade-up rounded-2xl bg-slate-900/[0.035] p-3"
            style={{ animationDelay: `${120 + i * 70}ms` }}
          >
            <s.icon size={16} aria-hidden className="text-indigo-500" />
            <p className="mt-1.5 text-2xl font-bold tabular-nums">{s.value}</p>
            <p className="text-xs text-slate-500">{s.label}</p>
          </div>
        ))}
      </div>
      {partnerLine && <p className="mt-3 text-sm text-slate-600">{partnerLine}</p>}
    </Card>
  )
}
