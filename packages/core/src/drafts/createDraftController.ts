import type { DraftSnapshot, DraftsConfig, DraftStatus } from './types'

/** Draft-related fields the controller keeps in the flow's state. */
export interface DraftFields {
  draftStatus: DraftStatus
  pendingDraft: DraftSnapshot | null
  lastSavedAt: number | null
  draftError: Error | null
}

/** What the controller needs from the flow. */
export interface DraftControllerOptions {
  config: DraftsConfig
  subscribe: (listener: () => void) => () => void
  setDraftFields: (patch: Partial<DraftFields>) => void
  getPendingDraft: () => DraftSnapshot | null
  /** Snapshot of the current values and step. */
  takeSnapshot: (version: number) => DraftSnapshot
  /** Identity of what gets saved; a save is scheduled when it changes. */
  changeKey: () => readonly unknown[]
  /** Restores a snapshot into the flow. */
  applySnapshot: (snapshot: DraftSnapshot) => void
}

/** Loads, saves and clears a flow's draft. */
export interface DraftController {
  /** Loads the draft; saving starts once it has loaded. Safe to call repeatedly. */
  hydrate: () => Promise<void>
  /** Applies the pending draft (in `prompt` mode). */
  restore: () => void
  /** Drops the pending draft and deletes the stored one. */
  discard: () => Promise<void>
  /** Saves now instead of waiting for the debounce. */
  flush: () => Promise<void>
  /** Cancels pending saves and deletes the stored draft. */
  clear: () => Promise<void>
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

function sameKey(
  first: readonly unknown[],
  second: readonly unknown[]
): boolean {
  return (
    first.length === second.length &&
    first.every((part, index) => Object.is(part, second[index]))
  )
}

/**
 * Creates the controller that keeps a flow's draft in sync with storage.
 *
 * Saving only starts after the draft has loaded, so an empty form never
 * overwrites a saved draft. If loading fails, saving stays off and
 * `hydrate()` can be called again to retry.
 *
 * @param options - Draft config and hooks into the flow.
 * @returns A {@link DraftController}.
 */
export function createDraftController(
  options: DraftControllerOptions
): DraftController {
  const { config, setDraftFields } = options
  const version = config.version ?? 1
  const debounceMs = config.debounceMs ?? 1000

  let hydrated = false
  let hydration: Promise<void> | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let lastKey = options.changeKey()
  // Storage calls run one after another so the last change always wins.
  let queue: Promise<void> = Promise.resolve()

  function cancelTimer(): void {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  function enqueue(task: () => Promise<void>): Promise<void> {
    queue = queue.then(task, task)
    return queue
  }

  function persist(): Promise<void> {
    const snapshot = options.takeSnapshot(version)
    return enqueue(async () => {
      setDraftFields({ draftStatus: 'saving' })
      try {
        await config.storage.save(snapshot)
        setDraftFields({
          draftStatus: 'ready',
          lastSavedAt: snapshot.updatedAt,
          draftError: null,
        })
      } catch (error: unknown) {
        setDraftFields({ draftStatus: 'error', draftError: toError(error) })
      }
    })
  }

  options.subscribe(() => {
    if (!hydrated) return
    const key = options.changeKey()
    if (sameKey(key, lastKey)) return
    lastKey = key
    cancelTimer()
    timer = setTimeout(() => {
      timer = null
      void persist()
    }, debounceMs)
  })

  function upgrade(snapshot: DraftSnapshot): DraftSnapshot | null {
    if (snapshot.version === version) return snapshot
    if (config.migrate === undefined) return null
    const values = config.migrate(snapshot.values, snapshot.version)
    return values === null ? null : { ...snapshot, version, values }
  }

  async function load(): Promise<void> {
    setDraftFields({ draftStatus: 'loading', draftError: null })
    try {
      const loaded = await config.storage.load()
      const snapshot = loaded === null ? null : upgrade(loaded)
      if (loaded !== null && snapshot === null) await config.storage.clear()
      if (snapshot !== null && config.restore === 'prompt') {
        setDraftFields({ pendingDraft: snapshot })
      } else if (snapshot !== null) {
        options.applySnapshot(snapshot)
      }
      lastKey = options.changeKey()
      hydrated = true
      setDraftFields({ draftStatus: 'ready' })
    } catch (error: unknown) {
      hydration = null
      setDraftFields({ draftStatus: 'error', draftError: toError(error) })
    }
  }

  function hydrate(): Promise<void> {
    hydration ??= load()
    return hydration
  }

  function restore(): void {
    const pending = options.getPendingDraft()
    if (pending === null) return
    setDraftFields({ pendingDraft: null })
    options.applySnapshot(pending)
    // The restored draft is already saved; don't write it again.
    cancelTimer()
    lastKey = options.changeKey()
  }

  function clear(): Promise<void> {
    cancelTimer()
    setDraftFields({ pendingDraft: null, lastSavedAt: null })
    return enqueue(async () => {
      try {
        await config.storage.clear()
      } catch (error: unknown) {
        setDraftFields({ draftStatus: 'error', draftError: toError(error) })
      }
    })
  }

  function flush(): Promise<void> {
    if (timer === null) return queue
    cancelTimer()
    return persist()
  }

  return { hydrate, restore, discard: clear, flush, clear }
}
