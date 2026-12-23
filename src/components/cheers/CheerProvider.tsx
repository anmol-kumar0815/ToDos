import { PartyPopper, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { prefersReducedMotion } from '../../lib/motion'
import { CheerContext, type CheerAction, type CheerAvatar, type CheerInput } from './cheerContext'

const PARTNER = '#eb6834'
const MAX_VISIBLE = 3
/** How long a message stays up before it starts to fade, counted from when it appears. */
const SHOW_MS = 6000
/** How long each way of leaving takes; keep in step with toast-fade / toast-out in index.css. */
const LEAVE_MS = { slow: 1500, fast: 220 }

type Leaving = keyof typeof LEAVE_MS
type Toast = CheerInput & { id: number; leaving: Leaving | null; sent: string | null }

/** Shows cheer messages as chat bubbles at the bottom of the screen. */
export function CheerProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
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

  const select = useCallback((id: number, action: CheerAction) => {
    action.onSelect()
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, sent: action.emoji } : t)))
  }, [])

  const api = useMemo(() => ({ cheer }), [cheer])

  return (
    <CheerContext.Provider value={api}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 px-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {toasts.map((t) => (
          <Bubble key={t.id} toast={t} onDismiss={dismiss} onSelect={select} />
        ))}
      </div>
    </CheerContext.Provider>
  )
}

function Bubble({
  toast,
  onDismiss,
  onSelect,
}: {
  toast: Toast
  onDismiss: (id: number, how?: Leaving) => void
  onSelect: (id: number, action: CheerAction) => void
}) {
  const big = toast.tone === 'big'
  // A beat of "typing…" first, so it reads like someone replying rather than a system alert.
  const [typing, setTyping] = useState(() => !prefersReducedMotion())
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (!typing) return
    const id = window.setTimeout(() => setTyping(false), big ? 800 : 550)
    return () => window.clearTimeout(id)
  }, [typing, big])

  // Fades out SHOW_MS after it appears. Hovering pauses the countdown and leaving resumes it,
  // with at least a moment left so it doesn't vanish the instant the pointer moves away.
  const remaining = useRef(SHOW_MS)
  useEffect(() => {
    if (paused || toast.leaving) return
    const started = Date.now()
    const id = window.setTimeout(() => onDismiss(toast.id, 'slow'), remaining.current)
    return () => {
      window.clearTimeout(id)
      remaining.current = Math.max(1500, remaining.current - (Date.now() - started))
    }
  }, [paused, toast.leaving, toast.id, onDismiss])

  return (
    <div
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`w-full max-w-sm ${
        toast.leaving === 'slow'
          ? 'pointer-events-none animate-toast-fade'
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
        className={`flex items-start gap-3 rounded-2xl bg-white/95 p-3 pr-2 backdrop-blur-xl ${big ? '' : 'border border-white/70'}`}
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
