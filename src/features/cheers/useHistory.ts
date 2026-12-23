import { useCallback, useEffect, useRef, useState } from 'react'
import type { HistoryRow } from '../../lib/cheers/history'
import { supabase } from '../../lib/supabase'

/** Tasks planned and completed per person per day in the space, all time. */
async function getCompletionHistory(coupleId: string): Promise<HistoryRow[]> {
  const { data, error } = await supabase.rpc('completion_history', { p_couple_id: coupleId })
  if (error) throw error
  return data as HistoryRow[]
}

/**
 * The space's completion history, for streak and milestone messages. `rows` is null until it
 * loads, and stays null if it can't (for example before the migration is applied), in which
 * case those messages are simply skipped. Reloads when the day rolls over.
 */
export function useHistory(coupleId: string, today: string, enabled: boolean) {
  const [rows, setRows] = useState<HistoryRow[] | null>(null)
  const latest = useRef(0)

  const reload = useCallback(async () => {
    if (!enabled) return
    const request = ++latest.current
    try {
      const next = await getCompletionHistory(coupleId)
      if (request === latest.current) setRows(next)
    } catch {
      if (request === latest.current) setRows(null)
    }
  }, [coupleId, enabled])

  useEffect(() => {
    void reload()
  }, [reload, today])

  return { rows, reload }
}
