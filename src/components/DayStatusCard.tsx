import { format, parseISO } from 'date-fns'
import { Moon } from 'lucide-react'
import { useState } from 'react'
import { YOU_AND_PARTNER, type People } from '../lib/people'
import { Card } from './ui'

const YOU = '#2a78d6'
const PARTNER = '#eb6834'

const formatTime = (ts: string) => format(parseISO(ts), 'h:mm a')

type Props = {
  date: string
  today: string
  /** When you marked the day done, or null. */
  mine: string | null
  /** When your partner marked the day done; null if not, undefined if there's no partner yet. */
  partner: string | null | undefined
  onChange: (done: boolean) => Promise<void>
  people?: People
  /** Someone else's space: show both people's status, with no toggle. */
  readOnly?: boolean
  /** Every one of your tasks for the day is ticked: nudge toward calling it a day. */
  allDone?: boolean
  /** Opens the day's recap; offered once you've marked the day done. */
  onShowRecap?: () => void
}

/** "Done for the day" for you (with the toggle) and your partner. Hidden for future days. */
export function DayStatusCard({
  date,
  today,
  mine,
  partner,
  onChange,
  people = YOU_AND_PARTNER,
  readOnly = false,
  allDone = false,
  onShowRecap,
}: Props) {
  const [busy, setBusy] = useState(false)
  const isToday = date === today
  if (date > today) return null

  async function toggle(done: boolean) {
    setBusy(true)
    try {
      await onChange(done)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className={`grid gap-4 ${partner === undefined ? '' : 'grid-cols-2'}`} style={{ animationDelay: '30ms' }}>
      <div className="min-w-0">
        <Label color={YOU}>{people.mine}</Label>
        {readOnly ? (
          <Status at={mine} isToday={isToday} />
        ) : mine ? (
          <div className="animate-pop">
            <DoneChip at={mine} />
            <div className="mt-1 flex gap-3">
              {onShowRecap && (
                <button
                  onClick={onShowRecap}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
                >
                  See recap
                </button>
              )}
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
        ) : isToday ? (
          <div>
            {allDone && (
              <p className="animate-fade-up mb-1.5 text-xs font-medium text-indigo-600">Everything's ticked off.</p>
            )}
            <button
              onClick={() => void toggle(true)}
              disabled={busy}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition duration-200 active:scale-95 disabled:opacity-50 ${
                allDone
                  ? 'animate-nudge bg-linear-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25 hover:brightness-110'
                  : 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              <Moon size={15} aria-hidden />
              I'm done for today
            </button>
          </div>
        ) : (
          <NotMarked />
        )}
      </div>

      {partner !== undefined && (
        <div className="min-w-0">
          <Label color={PARTNER}>{people.partner}</Label>
          <Status at={partner} isToday={isToday} />
        </div>
      )}
    </Card>
  )
}

/** Someone's status without a toggle. */
function Status({ at, isToday }: { at: string | null; isToday: boolean }) {
  if (at) {
    return (
      <div className="animate-pop">
        <DoneChip at={at} />
      </div>
    )
  }
  if (isToday) {
    return (
      <p className="flex items-center gap-2 py-2 text-sm text-slate-500">
        <span className="size-2 animate-pulse rounded-full bg-amber-400" aria-hidden />
        Still going
      </p>
    )
  }
  return <NotMarked />
}

function Label({ color, children }: { color: string; children: string }) {
  return (
    <p className="mb-1.5 flex items-center gap-2 text-xs font-medium text-slate-500">
      <span className="size-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      <span className="truncate">{children}</span>
    </p>
  )
}

function DoneChip({ at }: { at: string }) {
  return (
    <p className="text-sm">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-2.5 py-1 font-semibold text-white">
        <Moon size={13} aria-hidden className="fill-white/30" />
        Done for the day
      </span>
      <span className="ml-1.5 text-xs text-slate-500">at {formatTime(at)}</span>
    </p>
  )
}

function NotMarked() {
  return <p className="py-2 text-sm text-slate-400">Didn't mark the day done</p>
}
