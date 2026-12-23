import { createContext, useContext } from 'react'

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

export type CheerApi = { cheer: (input: CheerInput) => void }

export const CheerContext = createContext<CheerApi | null>(null)

const SILENT: CheerApi = { cheer: () => {} }

/** Shows a message bubble. Does nothing outside a CheerProvider. */
export function useCheers(): CheerApi {
  return useContext(CheerContext) ?? SILENT
}
