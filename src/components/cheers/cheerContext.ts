import { createContext, useContext } from 'react'
import type { Completion } from '../../lib/stats'

/** Who's "talking" in a cheer bubble. */
export type CheerAvatar =
  | { kind: 'app' }
  | { kind: 'party' }
  | { kind: 'partner'; initial: string }
  | { kind: 'emoji'; emoji: string }

/** A quick reply button on a cheer, like sending a 🙌. */
export type CheerAction = { key: string; emoji: string; label: string; onSelect: () => void }

export type CheerInput = {
  text: string
  tone?: 'small' | 'big'
  avatar?: CheerAvatar
  chips?: string[]
  actions?: CheerAction[]
}

/**
 * The moment after you tick a task: the screen dims, your ring fills from where it was to where
 * it is now, and the messages appear with a bar counting down until it all fades away.
 */
export type CelebrationInput = {
  progress: { label: string; color: string; from: Completion; to: Completion }
  messages: CheerInput[]
  confetti?: boolean
}

export type CheerApi = {
  cheer: (input: CheerInput) => void
  celebrate: (input: CelebrationInput) => void
}

export const CheerContext = createContext<CheerApi | null>(null)

const SILENT: CheerApi = { cheer: () => {}, celebrate: () => {} }

/** Shows message bubbles and celebrations. Does nothing outside a CheerProvider. */
export function useCheers(): CheerApi {
  return useContext(CheerContext) ?? SILENT
}
