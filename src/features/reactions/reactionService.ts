import { supabase } from '../../lib/supabase'

export type ReactionKey = 'high_five' | 'heart' | 'fire' | 'clap'

export const REACTIONS: { key: ReactionKey; emoji: string; label: string }[] = [
  { key: 'high_five', emoji: '🙌', label: 'High five' },
  { key: 'heart', emoji: '❤️', label: 'Love' },
  { key: 'fire', emoji: '🔥', label: 'On fire' },
  { key: 'clap', emoji: '👏', label: 'Applause' },
]

export function reactionInfo(key: ReactionKey) {
  return REACTIONS.find((r) => r.key === key)!
}

/** Someone's reaction to a task. */
export type Reaction = { task_id: string; user_id: string; emoji: ReactionKey }

/** Current reactions on the given tasks (ones taken back are left out). */
export async function getReactions(taskIds: string[]): Promise<Reaction[]> {
  if (taskIds.length === 0) return []
  const { data, error } = await supabase
    .from('task_reactions')
    .select('task_id, user_id, emoji')
    .in('task_id', taskIds)
    .not('emoji', 'is', null)
  if (error) throw error
  return data as Reaction[]
}

/** Reacts to a task as the signed-in user, changes the reaction, or (with null) takes it back. */
export async function setReaction(taskId: string, userId: string, emoji: ReactionKey | null) {
  const { error } = await supabase
    .from('task_reactions')
    .upsert({ task_id: taskId, user_id: userId, emoji }, { onConflict: 'task_id,user_id' })
  if (error) throw error
}
