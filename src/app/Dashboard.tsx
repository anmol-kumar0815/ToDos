import { ChevronDown, Eye, LogOut, ShieldCheck, Users } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { CheerProvider } from '../components/cheers/CheerProvider'
import type { SpaceOption } from '../components/TaskForm'
import { Button, InlineLoading, Logo } from '../components/ui'
import type { OtherSpace } from '../features/admin/adminService'
import { useIsAdmin } from '../features/admin/useIsAdmin'
import { useOtherSpaces } from '../features/admin/useOtherSpaces'
import { signOut } from '../features/auth/authService'
import { labelSpaces } from '../features/workspace/labels'
import { useToday } from '../hooks/useToday'
import { APP_NAME } from '../lib/app'
import { peopleFromEmails, YOU_AND_PARTNER } from '../lib/people'
import type { Workspace } from '../types'
import { SpacePage } from './SpacePage'
import { TodayTab } from './TodayTab'

// Statistics pulls in the charting library, so load it only when opened.
const StatsTab = lazy(() => import('./StatsTab').then((m) => ({ default: m.StatsTab })))
// Only admins ever open this, so keep it out of everyone else's download.
const AdminPage = lazy(() => import('./AdminPage').then((m) => ({ default: m.AdminPage })))

const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Statistics' },
  { id: 'streaks', label: 'Streaks' },
] as const
type TabId = (typeof TABS)[number]['id']
/** Main tabs, the Space page, or the admin page. */
type View = 'tabs' | 'space' | 'admin'

type Props = {
  userId: string
  /** Every space the user belongs to. */
  workspaces: Workspace[]
  /** The space currently shown. */
  workspace: Workspace
  onSelect: (spaceId: string) => void
  onAdded: (spaceId: string) => void | Promise<void>
  /** Re-fetches the spaces, e.g. to see whether the partner has joined. */
  onRefresh: () => void
  /** Re-fetches the spaces after one was deleted; resolves once the list is fresh. */
  onDeleted: () => Promise<void>
}

export function Dashboard({ userId, workspaces, workspace, onSelect, onAdded, onRefresh, onDeleted }: Props) {
  const { couple, members } = workspace
  const [tab, setTab] = useState<TabId>('today')
  const [view, setView] = useState<View>('tabs')
  const admin = useIsAdmin()
  const labels = labelSpaces(workspaces)
  const spaceOptions = workspaces.map((w) => ({ id: w.couple.id, label: labels.get(w.couple.id)! }))
  const activeIndex = TABS.findIndex((t) => t.id === tab)

  // Admins can also open spaces they aren't in, read-only. Not remembered across reloads, so the
  // app always opens on one of the user's own spaces. A space the admin has since joined counts
  // as their own.
  const ownIds = new Set(workspaces.map((w) => w.couple.id))
  const others = useOtherSpaces(admin).filter((s) => !ownIds.has(s.id))
  const otherOptions = others.map((s) => ({ id: s.id, label: otherSpaceLabel(s) }))
  const [observedId, setObservedId] = useState<string | null>(null)
  const observed = others.find((s) => s.id === observedId) ?? null

  // Who the Today and Statistics views are about: the user and their partner, or the members
  // of the space being viewed (first to join is listed first).
  const shown = observed
    ? {
        spaceId: observed.id,
        timezone: observed.timezone,
        userId: observed.members[0].user_id,
        partnerId: observed.members[1]?.user_id ?? null,
        people: peopleFromEmails(observed.members.map((m) => m.email)),
        readOnly: true,
      }
    : {
        spaceId: couple.id,
        timezone: couple.timezone,
        userId,
        partnerId: members.find((m) => m.user_id !== userId)?.user_id ?? null,
        people: YOU_AND_PARTNER,
        readOnly: false,
      }
  const today = useToday(shown.timezone)

  function selectSpace(id: string) {
    if (ownIds.has(id)) {
      setObservedId(null)
      onSelect(id)
    } else {
      setObservedId(id)
      setView('tabs')
    }
  }

  // Full width on phones and tablets; a centered column on desktop, where it would look stretched.
  // Cheer bubbles live out here so they stay up when you switch tabs.
  return (
    <CheerProvider>
    <div className="min-h-dvh px-3 pb-12 lg:mx-auto lg:max-w-lg lg:px-4">
      <div className="sticky top-0 z-10 -mx-3 bg-[#f6f7fb]/80 px-3 pb-3 lg:-mx-4 lg:px-4 pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-xl">
        <header className="mb-3 flex items-center gap-3">
          <Logo size={36} />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold leading-tight tracking-tight">{APP_NAME}</h1>
            <SpaceSwitcher own={spaceOptions} others={otherOptions} activeId={shown.spaceId} onSelect={selectSpace} />
          </div>
          <Button
            variant="ghost"
            aria-label={members.length < 2 ? 'Your space (invite your partner)' : 'Your space'}
            aria-pressed={view === 'space'}
            className="relative"
            onClick={() => {
              if (view !== 'space') onRefresh()
              // The Space page is about the user's own space, so leave any space being viewed.
              setObservedId(null)
              setView((v) => (v === 'space' ? 'tabs' : 'space'))
            }}
          >
            <Users size={18} />
            {/* Nudge until the partner has joined. */}
            {members.length < 2 && (
              <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-indigo-500 ring-2 ring-[#f6f7fb]" aria-hidden />
            )}
          </Button>
          {admin && (
            <Button
              variant="ghost"
              aria-label="Admin"
              aria-pressed={view === 'admin'}
              onClick={() => setView((v) => (v === 'admin' ? 'tabs' : 'admin'))}
            >
              <ShieldCheck size={18} />
            </Button>
          )}
          <Button variant="ghost" aria-label="Sign out" onClick={() => void signOut()}>
            <LogOut size={18} />
          </Button>
        </header>

        {view === 'tabs' && observed && (
          <div className="animate-fade-up mb-3 flex items-center gap-2 rounded-2xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
            <Eye size={16} aria-hidden className="shrink-0" />
            <p className="min-w-0 flex-1">
              Viewing <span className="font-semibold break-words">{otherSpaceLabel(observed)}</span> (read-only)
            </p>
            <button
              onClick={() => setObservedId(null)}
              className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold transition hover:bg-amber-100"
            >
              Back to mine
            </button>
          </div>
        )}

        {view === 'tabs' && (
          <nav aria-label="Sections" className="relative grid grid-cols-3 rounded-2xl bg-slate-900/[0.06] p-1">
            <span
              aria-hidden
              className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-xl bg-white shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.34,1.2,0.64,1)]"
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
            />
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
                className={`relative z-10 rounded-xl py-2 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                  tab === t.id ? 'text-indigo-700' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        )}
      </div>

      {/* Keyed by view so each switch replays the entrance animation. */}
      <div key={view === 'tabs' ? `${shown.spaceId}:${tab}` : view} className="mt-4 animate-fade-up">
        {view === 'admin' && admin ? (
          <Suspense fallback={<InlineLoading label="Loading…" />}>
            <AdminPage onBack={() => setView('tabs')} />
          </Suspense>
        ) : view === 'space' ? (
          <SpacePage
            workspaces={workspaces}
            workspace={workspace}
            onSelect={selectSpace}
            onAdded={onAdded}
            onDeleted={async () => {
              // The app falls back to another space (or to create/join when none are left).
              await onDeleted()
              setView('tabs')
            }}
            onBack={() => setView('tabs')}
          />
        ) : tab === 'today' ? (
          <TodayTab
            coupleId={shown.spaceId}
            userId={shown.userId}
            partnerId={shown.partnerId}
            today={today}
            spaces={spaceOptions}
            people={shown.people}
            readOnly={shown.readOnly}
          />
        ) : (
          <Suspense fallback={<InlineLoading label="Loading…" />}>
            <StatsTab coupleId={shown.spaceId} userId={shown.userId} today={today} view={tab} people={shown.people} />
          </Suspense>
        )}
      </div>
    </div>
    </CheerProvider>
  )
}

/** "Space name · alex & sam", so same-named spaces can be told apart. */
function otherSpaceLabel(space: OtherSpace): string {
  const people = peopleFromEmails(space.members.map((m) => m.email))
  return `${space.name} · ${space.members.length > 1 ? `${people.mine} & ${people.partner}` : people.mine}`
}

/**
 * Space name under the app title; a native picker when there's more than one to choose from.
 * Admins also get the spaces they aren't in, in their own group.
 */
function SpaceSwitcher({
  own,
  others,
  activeId,
  onSelect,
}: {
  own: SpaceOption[]
  others: SpaceOption[]
  activeId: string
  onSelect: (spaceId: string) => void
}) {
  const name = [...own, ...others].find((o) => o.id === activeId)?.label

  if (own.length + others.length < 2) {
    return <p className="truncate text-xs text-slate-500">{name}</p>
  }

  const options = (list: SpaceOption[]) =>
    list.map((o) => (
      <option key={o.id} value={o.id}>
        {o.label}
      </option>
    ))

  return (
    <span className="relative -ml-2 inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-900/5 hover:text-slate-800 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-500/40">
      <span className="truncate">{name}</span>
      <ChevronDown size={12} aria-hidden className="shrink-0" />
      <select
        aria-label="Switch space"
        value={activeId}
        onChange={(e) => onSelect(e.target.value)}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      >
        {others.length === 0 ? (
          options(own)
        ) : (
          <>
            <optgroup label="Your spaces">{options(own)}</optgroup>
            <optgroup label="Other spaces (view only)">{options(others)}</optgroup>
          </>
        )}
      </select>
    </span>
  )
}
