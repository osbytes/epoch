/**
 * Configuration for the localStorage persistence engine.
 */
export interface PersistConfig {
  /** localStorage key used to store the draft. */
  key: string
  /** Debounce delay in milliseconds before writing to localStorage. Defaults to 1000. */
  debounceMs?: number
}

/**
 * Engine that handles saving, loading, and clearing persisted draft values.
 */
export interface PersistEngine {
  /** Serializes and debounce-saves data to localStorage. */
  save: (data: unknown) => void
  /** Loads and parses data from localStorage. Returns `null` if missing or invalid. */
  load: () => unknown | null
  /** Removes the persisted draft from localStorage and cancels pending saves. */
  clear: () => void
  /** Connects the engine to a reactive store so value changes are auto-persisted. */
  connectToStore: <TValues>(store: {
    getState: () => { values: Partial<TValues> }
    subscribe: (listener: () => void) => () => void
  }) => () => void
}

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

/**
 * Creates a persistence engine backed by `localStorage`.
 *
 * Every method is a no-op when `localStorage` is unavailable, so creating
 * an engine is safe during server-side rendering.
 *
 * @param config - Persistence configuration.
 * @returns A `PersistEngine` instance.
 */
export function createPersistEngine(config: PersistConfig): PersistEngine {
  const { key, debounceMs = 1000 } = config
  let timeout: ReturnType<typeof setTimeout> | null = null

  const engine: PersistEngine = {
    save: (data) => {
      if (timeout !== null) clearTimeout(timeout)
      timeout = setTimeout(() => {
        getBrowserStorage()?.setItem(key, JSON.stringify(data))
      }, debounceMs)
    },

    load: () => {
      const raw = getBrowserStorage()?.getItem(key)
      if (!raw) return null
      try {
        return JSON.parse(raw)
      } catch {
        return null
      }
    },

    clear: () => {
      if (timeout !== null) clearTimeout(timeout)
      getBrowserStorage()?.removeItem(key)
    },

    connectToStore: (store) => {
      // Only save when the values object changes, not on errors or status updates.
      let lastValues = store.getState().values
      return store.subscribe(() => {
        const { values } = store.getState()
        if (values === lastValues) return
        lastValues = values
        engine.save(values)
      })
    },
  }

  return engine
}
