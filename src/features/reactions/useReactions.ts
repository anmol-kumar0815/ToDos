import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { getReactions, setReaction, type Reaction, type ReactionKey } from './reactionService'

/**
 * Reactions on the given tasks, kept fresh via Realtime, focus and reconnect. `available` stays
 * false if they can't be loaded (for example before the migration is applied), so the feature
 * hides itself instead of breaking the page. `loadedFor` says which tasks the list is for.
 */
export function useReactions(taskIds: string[]) {
  // A string key so a new array with the same ids doesn't restart anything.
  const key = [...new Set(taskIds)].sort().join(',')
  const [state, setState] = useState<{ key: string; list: Reaction[] } | null>(null)
  const [available, setAvailable] = useState(false)
  const latest = useRef(0)

  const reload = useCallback(async () => {
    const request = ++latest.current
    try {
      const list = await getReactions(key ? key.split(',') : [])
      if (request !== latest.current) return
      setState({ key, list })
      setAvailable(true)
    } catch {
      if (request === latest.current) setAvailable(false)
    }
  }, [key])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    const channel = supabase
      .channel(`task_reactions:${crypto.randomUUID()}`)
      // RLS decides which reactions reach this browser: only ones on tasks it can see.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_reactions' }, () => void reload())
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void reload()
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
  }, [reload])

  /** Shows the change right away, then saves it; on failure the saved state comes back. */
  const react = useCallback(
    async (taskId: string, userId: string, emoji: ReactionKey | null) => {
      latest.current++ // an older load in flight must not undo what's shown
      setState((prev) => {
        if (!prev) return prev
        const others = prev.list.filter((r) => !(r.task_id === taskId && r.user_id === userId))
        return { ...prev, list: emoji ? [...others, { task_id: taskId, user_id: userId, emoji }] : others }
      })
      try {
        await setReaction(taskId, userId, emoji)
      } finally {
        await reload()
      }
    },
    [reload],
  )

  return {
    reactions: state?.list ?? [],
    loadedFor: state?.key ?? null,
    key,
    available,
    react,
  }
}
