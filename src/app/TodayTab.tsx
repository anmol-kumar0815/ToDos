import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { confetti } from '../components/cheers/confetti'
import { DayRecap } from '../components/DayRecap'
import { DayStatus, MyDayStatus } from '../components/DayStatus'
import { ProgressCard } from '../components/ProgressCard'
import type { SpaceOption } from '../components/TaskForm'
import { TaskList } from '../components/TaskList'
import { Button, InlineLoading } from '../components/ui'
import {
  addTask,
  deleteTask,
  saveTask,
  setTaskCompleted,
} from '../features/tasks/taskService'
import { useCelebrations } from '../features/cheers/useCelebrations'
import { useHistory } from '../features/cheers/useHistory'
import { setDayDone } from '../features/day/dayService'
import type { ReactionKey } from '../features/reactions/reactionService'
import { useReactions } from '../features/reactions/useReactions'
import { useDayDone } from '../hooks/useDayDone'
import { useTasks } from '../hooks/useTasks'
import { formatLongDate, shiftDate } from '../lib/dates'
import { errorMessage } from '../lib/errors'
import { expandCarryOvers } from '../lib/carryover'
import { recapBucket } from '../lib/cheers/compose'
import { personDays, streakInfo } from '../lib/cheers/history'
import { YOU_AND_PARTNER, type People } from '../lib/people'
import { completion } from '../lib/stats'
import type { Task, TaskInput } from '../types'

type Props = {
  coupleId: string
  /** Whose tasks are listed first: the signed-in user, or the first member in read-only mode. */
  userId: string
  /** The other member of this space, or null until they join. */
  partnerId: string | null
  today: string
  /** Every space the user is in, for adding a task to several at once. */
  spaces: SpaceOption[]
  /** Names for the two people; "You" and "Partner" when not given. */
  people?: People
  /** An admin viewing someone else's space: everything is shown, nothing can be changed. */
  readOnly?: boolean
}

export function TodayTab({
  coupleId,
  userId,
  partnerId,
  today,
  spaces,
  people = YOU_AND_PARTNER,
  readOnly = false,
}: Props) {
  // null means "follow today", so the view rolls over at midnight.
  const [selected, setSelected] = useState<string | null>(null)
  const date = selected ?? today
  const { tasks, loading, error, reload, mutate } = useTasks(coupleId, date, date)
  const [actionError, setActionError] = useState<string | null>(null)
  const dayStatus = useDayDone(partnerId ? [userId, partnerId] : [userId], date)
  const myDoneAt = dayStatus.doneAt.get(userId) ?? null
  const partnerDoneAt = partnerId ? (dayStatus.doneAt.get(partnerId) ?? null) : undefined
  // "Done for the day" under each ring: not for future days, and only once loaded for this day
  // (while another day loads, the status still holds the previous one's).
  const showDayStatus = dayStatus.available && dayStatus.loadedDay === date && date <= today
  const history = useHistory(coupleId, today, !readOnly)
  // The day the recap is open for, if any.
  const [recapDate, setRecapDate] = useState<string | null>(null)

  // The day's own tasks plus read-only entries for those carried over from it.
  const dayTasks = useMemo(() => expandCarryOvers(tasks).filter((t) => t.task_date === date), [tasks, date])
  const mine = dayTasks.filter((t) => t.user_id === userId)
  const partner = dayTasks.filter((t) => t.user_id !== userId)
  const reactions = useReactions(dayTasks.filter((t) => t.movedTo === null).map((t) => t.id))

  function react(task: Task, key: ReactionKey | null) {
    setActionError(null)
    reactions.react(task.id, userId, key).catch((err) => setActionError(errorMessage(err)))
  }

  const celebrations = useCelebrations({
    enabled: !readOnly,
    coupleId,
    userId,
    partnerId,
    date,
    today,
    tasks: dayTasks,
    partnerDoneAt,
    partnerDoneLoadedFor: dayStatus.loadedDay,
    history: history.rows,
    reactions: reactions.reactions,
    reactionsLoadedFor: reactions.loadedFor,
    reactionsAvailable: reactions.available,
    people,
    onReact: react,
  })

  /** Ticks or unticks right away (with a cheer when ticking), then saves; rolls back on failure. */
  function toggle(task: Task) {
    const completing = task.completed_at === null
    if (completing) celebrations.celebrateCompletion(task)
    setActionError(null)
    mutate(task.id, { completed_at: completing ? new Date().toISOString() : null }, () =>
      setTaskCompleted(task, completing),
    )
      // Ticking an earlier day can change streaks the stored history doesn't know about yet.
      .then(() => {
        if (date !== today) void history.reload()
      })
      .catch((err) => setActionError(errorMessage(err)))
  }

  async function changeDayDone(done: boolean) {
    setActionError(null)
    try {
      await setDayDone(userId, date, done)
      await dayStatus.reload()
      setRecapDate(done ? date : null)
      if (done && completion(mine).percent === 100) confetti('medium')
    } catch (err) {
      setActionError(errorMessage(err))
    }
  }

  const myStreak =
    history.rows && date === today ? streakInfo(personDays(history.rows, userId, date, completion(mine)), today).current : null

  /** Runs a mutation, then refreshes. Failures show in the banner; resolves to whether it succeeded. */
  async function act(action: () => Promise<void>): Promise<boolean> {
    setActionError(null)
    try {
      await action()
      await reload()
      return true
    } catch (err) {
      setActionError(errorMessage(err))
      return false
    }
  }

  /** Like act, but rejects on failure so a form keeps what the user typed. */
  async function actOrThrow(action: () => Promise<void>) {
    if (!(await act(action))) throw new Error('Task was not saved')
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button variant="ghost" aria-label="Previous day" className="rounded-full p-2.5!" onClick={() => setSelected(shiftDate(date, -1))}>
          <ChevronLeft size={20} />
        </Button>
        {/* Keyed by date so changing day replays the title animation. */}
        <div key={date} className="animate-fade-up text-center">
          <p className="text-lg font-semibold tracking-tight">{formatLongDate(date)}</p>
          {date === today ? (
            <p className="text-xs font-medium text-indigo-600">Today</p>
          ) : (
            <button className="text-xs font-medium text-indigo-600 hover:underline" onClick={() => setSelected(null)}>
              Back to today
            </button>
          )}
        </div>
        <Button variant="ghost" aria-label="Next day" className="rounded-full p-2.5!" onClick={() => setSelected(shiftDate(date, 1))}>
          <ChevronRight size={20} />
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          Couldn't load tasks: {error}{' '}
          <button className="underline" onClick={() => void reload()}>Retry</button>
        </p>
      )}
      {actionError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{actionError}</p>
      )}

      {loading ? (
        <InlineLoading label="Loading tasks…" />
      ) : (
        <>
          <ProgressCard
            mine={completion(mine)}
            partner={completion(partner)}
            people={people}
            mineStatus={
              showDayStatus &&
              (readOnly ? (
                <DayStatus at={myDoneAt} isToday={date === today} />
              ) : (
                <MyDayStatus
                  at={myDoneAt}
                  isToday={date === today}
                  allDone={completion(mine).percent === 100}
                  onChange={changeDayDone}
                  onShowRecap={() => setRecapDate(date)}
                />
              ))
            }
            partnerStatus={showDayStatus && partnerDoneAt !== undefined && <DayStatus at={partnerDoneAt} isToday={date === today} />}
          />
          {recapDate === date && !readOnly && (
            // Re-keyed when the day's outcome changes, so the headline is picked for the new one.
            <DayRecap
              key={`${date}:${recapBucket(completion(mine))}`}
              date={date}
              tasks={mine}
              streak={myStreak}
              partner={partnerId ? { completion: completion(partner), doneForDay: !!partnerDoneAt } : null}
              partnerName={celebrations.partnerName}
              onClose={() => setRecapDate(null)}
            />
          )}
          <TaskList
            tasks={dayTasks}
            userId={userId}
            spaces={spaces}
            currentSpaceId={coupleId}
            partnerDoneAt={partnerDoneAt ?? null}
            onAdd={(input, spaceIds) => actOrThrow(() => addTask(spaceIds, userId, input, date))}
            onToggle={toggle}
            onEdit={(t: Task, input: TaskInput, spaceIds: string[]) => actOrThrow(() => saveTask(t, input, spaceIds))}
            onDelete={(t: Task) => void act(() => deleteTask(t))}
            people={people}
            readOnly={readOnly}
            reactions={reactions.reactions}
            onReact={reactions.available ? react : undefined}
          />
        </>
      )}
    </div>
  )
}
