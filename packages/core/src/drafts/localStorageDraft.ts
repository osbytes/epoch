import { parseDraftSnapshot } from './snapshot'
import type { DraftStorage } from './types'

/**
 * Returns `localStorage` when it exists and is usable, or `null` on the
 * server, in workers, or when the browser blocks storage access.
 *
 * @returns The storage object or `null`.
 */
export function getBrowserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** Options for {@link localStorageDraft}. */
export interface LocalStorageDraftOptions {
  /** `localStorage` key for this draft. */
  key: string
}

/**
 * Keeps the draft in the browser's `localStorage`.
 *
 * Every method does nothing (and `load` returns `null`) when `localStorage`
 * is unavailable, so it is safe during server rendering.
 *
 * @param options - The storage key.
 * @returns A `DraftStorage`.
 */
export function localStorageDraft(
  options: LocalStorageDraftOptions
): DraftStorage {
  const { key } = options

  return {
    load: async () => {
      const raw = getBrowserStorage()?.getItem(key)
      if (!raw) return null
      try {
        return parseDraftSnapshot(JSON.parse(raw))
      } catch {
        return null
      }
    },
    save: async (snapshot) => {
      getBrowserStorage()?.setItem(key, JSON.stringify(snapshot))
    },
    clear: async () => {
      getBrowserStorage()?.removeItem(key)
    },
  }
}
