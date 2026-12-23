import { format, parseISO } from 'date-fns'
import { Moon } from 'lucide-react'
import { useState } from 'react'

const formatTime = (ts: string) => format(parseISO(ts), 'h:mm a')

/**
 * Your "done for the day", shown under your ring: the button to mark it, or when you did with a
 * way to see the recap or undo it.
 */
export function MyDayStatus({
  at,
  isToday,
  allDone,
  onChange,
  onShowRecap,
}: {
  /** When you marked the day done, or null. */
  at: string | null
  isToday: boolean
  /** Every one of your tasks for the day is ticked: nudge toward calling it a day. */
  allDone: boolean
  onChange: (done: boolean) => Promise<void>
  /** Opens the day's recap; offered once you've marked the day done. */
  onShowRecap: () => void
}) {
  const [busy, setBusy] = useState(false)

  async function toggle(done: boolean) {
    setBusy(true)
    try {
      await onChange(done)
    } finally {
      setBusy(false)
    }
  }

  if (at) {
    return (
      <div className="animate-pop flex flex-col items-center gap-1.5">
        <DoneChip at={at} />
        <div className="flex gap-3">
          <button
            onClick={onShowRecap}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
          >
            See recap
          </button>
          {isToday && (
            <button
              onClick={() => void toggle(false)}
              disabled={busy}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline disabled:opacity-50"
            >
              Undo
            </button>
          )}
        </div>
      </div>
    )
  }
  if (!isToday) return <NotMarked />
  return (
    <button
      onClick={() => void toggle(true)}
      disabled={busy}
      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-center text-xs font-semibold leading-tight transition duration-200 active:scale-95 disabled:opacity-50 ${
        allDone
          ? 'animate-nudge bg-linear-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25 hover:brightness-110'
          : 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
      }`}
    >
      <Moon size={14} aria-hidden className="shrink-0" />
      I'm done for today
    </button>
  )
}

/** Someone's "done for the day" without a toggle: when they marked it, or that they're still going. */
export function DayStatus({ at, isToday }: { at: string | null; isToday: boolean }) {
  if (at) {
    return (
      <div className="animate-pop">
        <DoneChip at={at} />
      </div>
    )
  }
  if (isToday) {
    return (
      <p className="flex items-center gap-1.5 py-1 text-xs text-slate-500">
        <span className="size-2 shrink-0 animate-pulse rounded-full bg-amber-400" aria-hidden />
        Still going
      </p>
    )
  }
  return <NotMarked />
}

/** "🌙 Done · 9:41 PM": short enough to sit under a ring on a phone. */
function DoneChip({ at }: { at: string }) {
  const time = formatTime(at)
  return (
    <p
      title={`Done for the day at ${time}`}
      className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white"
    >
      <Moon size={12} aria-hidden className="shrink-0 fill-white/30" />
      <span className="sr-only">Done for the day at {time}</span>
      <span aria-hidden className="truncate">
        Done <span className="font-normal text-white/80">· {time}</span>
      </span>
    </p>
  )
}

function NotMarked() {
  return <p className="py-1 text-xs text-slate-400">Not marked done</p>
}
