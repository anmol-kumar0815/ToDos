import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { errorMessage } from '../lib/errors'
import { supabase } from '../lib/supabase'
import { getTasks } from '../features/tasks/taskService'
import type { Task } from '../types'

/**
 * A change shown before the server has confirmed it. Once saved, `settledAfter` is the last
 * request started before the save finished: any load started after that already includes the
 * change, so the override is dropped when such a load arrives (and not before, so a slower,
 * older load can't flash the old state back).
 */
type Override = { token: symbol; patch: Partial<Task>; settledAfter: number | null }

/**
 * Tasks for a couple over [from, to], kept fresh via Realtime. Realtime is
 * only a nudge to refetch; focus and reconnect also trigger a refetch.
 */
export function useTasks(coupleId: string, from: string, to: string) {
  const [fetched, setFetched] = useState<Task[]>([])
  const [overrides, setOverrides] = useState<ReadonlyMap<string, Override>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(0)

  const reload = useCallback(async () => {
    const request = ++latest.current
    try {
      const next = await getTasks(coupleId, from, to)
      if (request !== latest.current) return // a newer request superseded this one
      setFetched(next)
      setOverrides((prev) => {
        const settled = [...prev].filter(([, o]) => o.settledAfter !== null && request > o.settledAfter)
        if (settled.length === 0) return prev
        const rest = new Map(prev)
        for (const [id] of settled) rest.delete(id)
        return rest
      })
      setError(null)
    } catch (err) {
      if (request !== latest.current) return
      setError(errorMessage(err))
    } finally {
      if (request === latest.current) setLoading(false)
    }
  }, [coupleId, from, to])

  useEffect(() => {
    setLoading(true)
    void reload()
  }, [reload])

  useEffect(() => {
    const channel = supabase
      // Unique per effect run so a channel still being torn down is never reused.
      .channel(`tasks:${coupleId}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tasks',
          filter: `couple_id=eq.${coupleId}`,
        },
        () => void reload(),
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void reload() // catches changes missed while disconnected
      })

    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    window.addEventListener('online', onVisible)

    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
      window.removeEventListener('online', onVisible)
      void supabase.removeChannel(channel)
    }
  }, [coupleId, from, to, reload])

  const tasks = useMemo(
    () =>
      overrides.size === 0
        ? fetched
        : fetched.map((t) => {
            const o = overrides.get(t.id)
            return o ? { ...t, ...o.patch } : t
          }),
    [fetched, overrides],
  )

  /**
   * Shows `patch` on the task right away, then runs `save`. On success the change stays until
   * a fresh load confirms it; on failure it's rolled back and the error is rethrown.
   */
  const mutate = useCallback(
    async (taskId: string, patch: Partial<Task>, save: () => Promise<void>) => {
      const token = Symbol(taskId)
      const mine = (o: Override | undefined) => o?.token === token
      setOverrides((prev) => new Map(prev).set(taskId, { token, patch, settledAfter: null }))
      try {
        await save()
      } catch (err) {
        setOverrides((prev) => {
          if (!mine(prev.get(taskId))) return prev
          const rest = new Map(prev)
          rest.delete(taskId)
          return rest
        })
        throw err
      }
      const settledAfter = latest.current
      setOverrides((prev) => {
        const o = prev.get(taskId)
        return o && mine(o) ? new Map(prev).set(taskId, { ...o, settledAfter }) : prev
      })
      await reload()
    },
    [reload],
  )

  return { tasks, loading, error, reload, mutate }
}
