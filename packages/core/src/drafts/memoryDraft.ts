import type { DraftSnapshot, DraftStorage } from './types'

/** A `DraftStorage` that keeps the draft in memory, with a peek for tests. */
export interface MemoryDraftStorage extends DraftStorage {
  /** The stored snapshot, or `null`. */
  current: () => DraftSnapshot | null
}

/**
 * Keeps the draft in memory. Useful in tests, and to simulate two devices
 * by giving two flows the same instance.
 *
 * @param initial - Optional snapshot to start with.
 * @returns A `DraftStorage` with a `current()` accessor.
 */
export function memoryDraft(
  initial: DraftSnapshot | null = null
): MemoryDraftStorage {
  let stored = initial

  return {
    load: async () => stored,
    save: async (snapshot) => {
      stored = snapshot
    },
    clear: async () => {
      stored = null
    },
    current: () => stored,
  }
}
