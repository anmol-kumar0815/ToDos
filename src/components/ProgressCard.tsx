import { Check, Heart } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTweenedNumber } from '../hooks/useTweenedNumber'
import { YOU_AND_PARTNER, type People } from '../lib/people'
import type { Completion } from '../lib/stats'
import { Card } from './ui'

const YOU = '#2a78d6'
const PARTNER = '#eb6834'

const RADIUS = 52
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/**
 * One person's ring, bar and count, with anything extra (like their day status) underneath. When
 * the numbers change, the ring, the percentage and the bar glide together from the old value to
 * the new one over `fillMs`.
 */
export function PersonRing({
  label,
  color,
  c,
  fillMs = 700,
  children,
}: {
  label: string
  color: string
  c: Completion
  fillMs?: number
  children?: ReactNode
}) {
  const percent = useTweenedNumber(c.percent ?? 0, fillMs)
  // Complete once the ring has actually closed, so the halo lands as it closes.
  const complete = c.percent === 100 && Math.round(percent) === 100
  // A halo the moment the ring closes (not when the page opens on an already-finished day).
  const [wasComplete, setWasComplete] = useState(complete)
  const [halo, setHalo] = useState(0)
  if (complete !== wasComplete) {
    setWasComplete(complete)
    setHalo(complete ? halo + 1 : 0)
  }
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-3">
      <div
        role="progressbar"
        aria-label={`${label} completion`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(c.percent ?? 0)}
        className="relative size-32 shrink-0"
      >
        {halo > 0 && (
          <span
            key={halo}
            aria-hidden
            onAnimationEnd={() => setHalo(0)}
            className="absolute inset-0 animate-halo rounded-full"
            style={{ boxShadow: `0 0 0 6px ${color}55, 0 0 30px 6px ${color}44` }}
          />
        )}
        <svg
          viewBox="0 0 120 120"
          className="size-full -rotate-90 transition-[filter] duration-700"
          style={complete ? { filter: `drop-shadow(0 0 6px ${color}66)` } : undefined}
        >
          <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="#e2e8f0" strokeWidth="10" />
          <circle
            cx="60"
            cy="60"
            r={RADIUS}
            fill="none"
            stroke={color}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - percent / 100)}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {c.percent === null ? (
            <span className="px-4 text-center text-xs text-slate-500">No tasks yet</span>
          ) : complete ? (
            <span key="complete" className="animate-pop flex flex-col items-center">
              <span className="text-3xl font-bold tabular-nums">100%</span>
              <span className="flex items-center gap-0.5 text-[11px] font-semibold" style={{ color }}>
                <Check size={11} strokeWidth={3.5} aria-hidden /> all done
              </span>
            </span>
          ) : (
            <>
              <span className="text-3xl font-bold tabular-nums">{Math.round(percent)}%</span>
              <span className="text-[11px] text-slate-500">complete</span>
            </>
          )}
        </div>
      </div>
      <div className="w-full">
        <p className="mb-1.5 flex items-center justify-center gap-2 text-sm font-medium">
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
          <span className="truncate">{label}</span>
        </p>
        <div className="h-2 overflow-hidden rounded-full bg-slate-200/70">
          <div className="h-full rounded-full" style={{ width: `${percent}%`, background: color }} />
        </div>
        <p className="mt-1.5 text-center text-xs text-slate-500 tabular-nums">
          {c.percent === null ? 'No tasks yet' : `${c.done}/${c.total} tasks`}
        </p>
      </div>
      {children && <div className="flex w-full flex-col items-center">{children}</div>}
    </div>
  )
}

/**
 * Both people's progress side by side, each with their "done for the day" status under their
 * ring when given (yours with the button to mark it).
 */
export function ProgressCard({
  mine,
  partner,
  people = YOU_AND_PARTNER,
  mineStatus,
  partnerStatus,
}: {
  mine: Completion
  partner: Completion
  people?: People
  mineStatus?: ReactNode
  partnerStatus?: ReactNode
}) {
  const both = mine.percent === 100 && partner.percent === 100
  return (
    <Card>
      {both && (
        <p className="animate-pop mb-4 flex items-center justify-center gap-1.5 rounded-full bg-linear-to-r from-[#2a78d6]/10 via-rose-500/10 to-[#eb6834]/10 px-3 py-1.5 text-sm font-semibold text-slate-700">
          <Heart size={14} aria-hidden className="fill-rose-400 text-rose-500" />
          Both lists clear
        </p>
      )}
      <div className="flex items-start gap-4">
        <PersonRing label={people.mine} color={YOU} c={mine}>
          {mineStatus}
        </PersonRing>
        <PersonRing label={people.partner} color={PARTNER} c={partner}>
          {partnerStatus}
        </PersonRing>
      </div>
    </Card>
  )
}
