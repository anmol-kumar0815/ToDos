import { PartyPopper, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { prefersReducedMotion } from '../../lib/motion'
import { PersonRing } from '../ProgressCard'
import { confetti } from './confetti'
import {
  CheerContext,
  type CelebrationInput,
  type CheerAction,
  type CheerAvatar,
  type CheerInput,
} from './cheerContext'

const PARTNER = '#eb6834'
const MAX_VISIBLE = 3
/** How long a message stays up before it starts to fade, counted from when it appears. */
const SHOW_MS = 6000
/** How long each way of leaving takes; keep in step with toast-fade / toast-out in index.css. */
const LEAVE_MS = { slow: 1500, fast: 220 }

// ─── The moment after a tick ──────────────────────────────────────────────────────────────
/** Let the checkmark's own animation (bounce and burst) finish before the screen dims. */
const CHECK_MS = 800
/** The ring pops in, then fills from the old value to the new one. */
const RING_DELAY_MS = 300
const RING_FILL_MS = 900
/** The messages slide up just after the ring appears. */
const MESSAGE_DELAY_MS = 200
/** How long the messages stay, which the bar under them counts down. */
const FOCUS_MS = 5000
/** Keep in step with moment-out / moment-fade in index.css. */
const MOMENT_LEAVE_MS = { slow: 1000, fast: 250 }

type Leaving = keyof typeof LEAVE_MS
type Toast = CheerInput & { id: number; leaving: Leaving | null; sent: string | null }
type Moment = Omit<CelebrationInput, 'messages'> & {
  id: number
  messages: Toast[]
  /** False while the checkmark is still animating. */
  shown: boolean
  /** The pointer is on one of its messages, so the countdown waits. */
  held: boolean
  leaving: Leaving | null
}

/**
 * Calls `onDone` after `ms` of running time. While `running` is false the countdown waits, then
 * carries on from where it was (with at least `minLeft` to go).
 */
function useCountdown(ms: number, onDone: () => void, running: boolean, minLeft = 0) {
  const remaining = useRef(ms)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })
  useEffect(() => {
    if (!running) return
    const started = Date.now()
    const id = window.setTimeout(() => done.current(), remaining.current)
    return () => {
      window.clearTimeout(id)
      remaining.current = Math.max(minLeft, remaining.current - (Date.now() - started))
    }
  }, [running, minLeft])
}

/**
 * Shows cheer messages as chat bubbles at the bottom of the screen, and the moment after you
 * tick a task: a dimmed screen with your ring filling in the middle while the messages show.
 */
export function CheerProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [moments, setMoments] = useState<Moment[]>([])
  const nextId = useRef(1)

  /** Slow fade when it times out; quick when closed with ✕. */
  const dismiss = useCallback((id: number, how: Leaving = 'fast') => {
    setToasts((list) => list.map((t) => (t.id === id && !t.leaving ? { ...t, leaving: how } : t)))
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), LEAVE_MS[how])
  }, [])

  const cheer = useCallback((input: CheerInput) => {
    const id = nextId.current++
    setToasts((list) => [
      ...list.filter((t) => !t.leaving).slice(-(MAX_VISIBLE - 1)),
      { ...input, id, leaving: null, sent: null },
    ])
  }, [])

  const celebrate = useCallback((input: CelebrationInput) => {
    const id = nextId.current++
    const messages = input.messages.map((m) => ({ ...m, id: nextId.current++, leaving: null, sent: null }))
    setMoments((list) => {
      const active = list.find((m) => !m.leaving)
      // Ticked again before the last one showed: one moment for both, with the ring going from
      // where it started and any big news kept. One already on screen makes way for the new one.
      const merge = active && !active.shown ? active : null
      const next: Moment = {
        ...input,
        id,
        progress: { ...input.progress, from: merge ? merge.progress.from : input.progress.from },
        messages: [...(merge ? merge.messages.filter((t) => t.tone === 'big') : []), ...messages].slice(-MAX_VISIBLE),
        confetti: !!input.confetti || !!merge?.confetti,
        shown: false,
        held: false,
        leaving: null,
      }
      const rest = list.flatMap((m) => (m !== active ? [m] : merge ? [] : [{ ...m, leaving: 'fast' as const }]))
      return [...rest, next]
    })
  }, [])

  const updateMoment = useCallback((id: number, change: (m: Moment) => Partial<Moment>) => {
    setMoments((list) => list.map((m) => (m.id === id ? { ...m, ...change(m) } : m)))
  }, [])
  const showMoment = useCallback((id: number) => updateMoment(id, () => ({ shown: true })), [updateMoment])
  const holdMoment = useCallback((id: number, held: boolean) => updateMoment(id, () => ({ held })), [updateMoment])
  /** Slow fade when the countdown runs out; quick when tapped away, closed with ✕ or Escape. */
  const leaveMoment = useCallback(
    (id: number, how: Leaving = 'fast') => updateMoment(id, (m) => ({ leaving: m.leaving ?? how })),
    [updateMoment],
  )
  const removeMoment = useCallback((id: number) => setMoments((list) => list.filter((m) => m.id !== id)), [])

  const select = useCallback((id: number, action: CheerAction) => {
    action.onSelect()
    const mark = (t: Toast) => (t.id === id ? { ...t, sent: action.emoji } : t)
    setToasts((list) => list.map(mark))
    setMoments((list) => list.map((m) => ({ ...m, messages: m.messages.map(mark) })))
  }, [])

  const api = useMemo(() => ({ cheer, celebrate }), [cheer, celebrate])

  return (
    <CheerContext.Provider value={api}>
      {children}
      {moments.map((m) => (
        <FocusMoment key={m.id} moment={m} onShow={showMoment} onLeave={leaveMoment} onGone={removeMoment} />
      ))}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 px-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {toasts.map((t) => (
          <Bubble key={t.id} toast={t} onDismiss={dismiss} onSelect={select} />
        ))}
        {moments
          .filter((m) => m.shown)
          .flatMap((m) =>
            m.messages.map((t) => (
              <Bubble
                key={t.id}
                toast={{ ...t, leaving: m.leaving }}
                onDismiss={(_id, how) => leaveMoment(m.id, how)}
                onSelect={select}
                countdown={{ ms: FOCUS_MS, delay: MESSAGE_DELAY_MS, paused: m.held }}
                onHold={(held) => holdMoment(m.id, held)}
              />
            )),
          )}
      </div>
    </CheerContext.Provider>
  )
}

/**
 * The dimmed screen and the ring in the middle, and the timing of it all: wait for the checkmark,
 * appear, fill the ring, count down, fade away.
 */
function FocusMoment({
  moment,
  onShow,
  onLeave,
  onGone,
}: {
  moment: Moment
  onShow: (id: number) => void
  onLeave: (id: number, how?: Leaving) => void
  onGone: (id: number) => void
}) {
  const { id, shown, held, leaving, progress, confetti: party } = moment
  const [ring, setRing] = useState(progress.from)

  // The checkmark keeps its own animation; this waits for it to finish.
  useEffect(() => {
    const t = window.setTimeout(() => onShow(id), CHECK_MS)
    return () => window.clearTimeout(t)
  }, [id, onShow])

  // Once on screen, fill the ring from the old value to the new one, with confetti for big news.
  useEffect(() => {
    if (!shown) return
    const t = window.setTimeout(() => {
      setRing(progress.to)
      if (party) confetti('big')
    }, RING_DELAY_MS)
    return () => window.clearTimeout(t)
  }, [shown, progress.to, party])

  // Counts down with the bar under the messages, which starts once they've slid in.
  useCountdown(MESSAGE_DELAY_MS + FOCUS_MS, () => onLeave(id, 'slow'), shown && !held && !leaving)

  useEffect(() => {
    if (!shown || leaving) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onLeave(id, 'fast')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shown, leaving, id, onLeave])

  useEffect(() => {
    if (!leaving) return
    const t = window.setTimeout(() => onGone(id), shown ? MOMENT_LEAVE_MS[leaving] : 0)
    return () => window.clearTimeout(t)
  }, [leaving, shown, id, onGone])

  if (!shown) return null
  const outStyle = leaving ? { animationDuration: `${MOMENT_LEAVE_MS[leaving]}ms` } : undefined
  return (
    <>
      <div
        aria-hidden
        onClick={() => onLeave(id, 'fast')}
        style={outStyle}
        className={`fixed inset-0 z-40 bg-slate-950/35 ${leaving ? 'pointer-events-none animate-overlay-out' : 'animate-overlay-in'}`}
      />
      <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-6">
        <div
          style={outStyle}
          className={`w-full max-w-60 rounded-3xl border border-white/70 bg-white/95 p-5 shadow-[0_24px_70px_rgb(15_23_42/0.3)] backdrop-blur-xl ${
            leaving ? 'animate-moment-out' : 'animate-pop'
          }`}
        >
          <PersonRing label={progress.label} color={progress.color} c={ring} fillMs={RING_FILL_MS} />
        </div>
      </div>
    </>
  )
}

function Bubble({
  toast,
  onDismiss,
  onSelect,
  countdown,
  onHold,
}: {
  toast: Toast
  onDismiss: (id: number, how?: Leaving) => void
  onSelect: (id: number, action: CheerAction) => void
  /** Part of the moment after a tick: the moment decides when it goes, and a bar shows how long is left. */
  countdown?: { ms: number; delay: number; paused: boolean }
  onHold?: (held: boolean) => void
}) {
  const big = toast.tone === 'big'
  // A beat of "typing…" first, so it reads like someone replying rather than a system alert.
  // Not in the moment after a tick, where the ring filling is that beat.
  const [typing, setTyping] = useState(() => !countdown && !prefersReducedMotion())
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (!typing) return
    const id = window.setTimeout(() => setTyping(false), big ? 800 : 550)
    return () => window.clearTimeout(id)
  }, [typing, big])

  // On its own, it fades SHOW_MS after it appears. Hovering pauses the countdown and leaving
  // resumes it, with at least a moment left so it doesn't vanish the instant the pointer moves away.
  useCountdown(SHOW_MS, () => onDismiss(toast.id, 'slow'), !countdown && !paused && !toast.leaving, 1500)

  const hold = (held: boolean) => {
    setPaused(held)
    onHold?.(held)
  }

  return (
    <div
      onPointerEnter={() => hold(true)}
      onPointerLeave={() => hold(false)}
      onFocus={() => hold(true)}
      onBlur={() => hold(false)}
      style={countdown && !toast.leaving ? { animationDelay: `${countdown.delay}ms` } : undefined}
      className={`w-full max-w-sm ${
        toast.leaving === 'slow'
          ? `pointer-events-none ${countdown ? 'animate-moment-fade' : 'animate-toast-fade'}`
          : toast.leaving === 'fast'
            ? 'pointer-events-none animate-toast-out'
            : 'pointer-events-auto animate-toast-in'
      } ${
        big
          ? 'rounded-[1.1rem] bg-linear-to-r from-indigo-500 via-violet-500 to-pink-500 p-[1.5px] shadow-[0_16px_50px_rgb(99_102_241/0.35)]'
          : 'rounded-2xl shadow-[0_12px_40px_rgb(15_23_42/0.16)]'
      }`}
    >
      <div
        className={`relative flex items-start gap-3 overflow-hidden rounded-2xl bg-white/95 p-3 pr-2 backdrop-blur-xl ${big ? '' : 'border border-white/70'}`}
      >
        <Avatar avatar={toast.avatar ?? { kind: big ? 'party' : 'app' }} />
        <div className="min-w-0 flex-1 pt-0.5">
          {typing ? (
            <span aria-hidden className="flex h-[22px] items-center gap-1">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="size-1.5 animate-typing rounded-full bg-slate-400"
                  style={{ animationDelay: `${i * 0.15}s` }}
                />
              ))}
            </span>
          ) : (
            <div className="animate-fade-up">
              <p className={`break-words leading-snug text-slate-800 ${big ? 'text-base font-semibold' : 'text-[15px]'}`}>
                {toast.text}
              </p>
              {toast.chips && toast.chips.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {toast.chips.map((chip) => (
                    <span
                      key={chip}
                      className="rounded-full bg-orange-50 px-2 py-0.5 text-xs font-semibold text-orange-700 ring-1 ring-inset ring-orange-200"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              )}
              {toast.actions && toast.actions.length > 0 &&
                (toast.sent ? (
                  <p className="animate-pop mt-2 text-sm font-medium text-slate-500">Sent {toast.sent}</p>
                ) : (
                  <div className="mt-2 flex gap-1.5">
                    {toast.actions.map((a) => (
                      <button
                        key={a.key}
                        type="button"
                        aria-label={a.label}
                        title={a.label}
                        onClick={() => onSelect(toast.id, a)}
                        className="rounded-full bg-slate-900/5 px-3 py-1 text-base leading-tight transition hover:scale-110 hover:bg-slate-900/10 active:scale-90"
                      >
                        {a.emoji}
                      </button>
                    ))}
                  </div>
                ))}
            </div>
          )}
        </div>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={() => onDismiss(toast.id)}
          className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-900/5 hover:text-slate-600"
        >
          <X size={15} />
        </button>
        {countdown && (
          // How long until it goes: runs down from full to empty, and waits while it's hovered.
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-slate-900/5 motion-reduce:hidden">
            <span
              className="block h-full origin-left animate-countdown bg-linear-to-r from-indigo-500 via-violet-500 to-pink-500"
              style={{
                animationDuration: `${countdown.ms}ms`,
                animationDelay: `${countdown.delay}ms`,
                animationPlayState: countdown.paused ? 'paused' : 'running',
              }}
            />
          </span>
        )}
      </div>
    </div>
  )
}

function Avatar({ avatar }: { avatar: CheerAvatar }) {
  const base = 'flex size-9 shrink-0 items-center justify-center'
  switch (avatar.kind) {
    case 'party':
      return (
        <span aria-hidden className={`${base} rounded-xl bg-linear-to-br from-amber-400 to-pink-500 text-white shadow-md shadow-pink-500/25`}>
          <PartyPopper size={18} />
        </span>
      )
    case 'partner':
      return (
        <span aria-hidden className={`${base} rounded-full text-sm font-bold text-white`} style={{ background: PARTNER }}>
          {avatar.initial}
        </span>
      )
    case 'emoji':
      return (
        <span aria-hidden className={`${base} rounded-full bg-amber-50 text-lg ring-1 ring-amber-100`}>
          {avatar.emoji}
        </span>
      )
    default:
      return (
        <span aria-hidden className={`${base} rounded-xl bg-linear-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/25`}>
          <Sparkles size={17} />
        </span>
      )
  }
}
