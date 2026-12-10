/**
 * A saved draft: the form values plus where the user was.
 *
 * Values are stored as a plain record because a draft may hold partial or
 * invalid input; the flow keeps only fields it knows when restoring.
 */
export interface DraftSnapshot {
  /** Draft format version; compared with `drafts.version` on restore. */
  version: number
  /** Step the user was on. */
  step: string
  /** Form values, possibly partial or invalid. */
  values: Record<string, unknown>
  /** When the draft was saved, in milliseconds since the epoch. */
  updatedAt: number
}

/**
 * Where drafts live. Each storage instance holds one draft, so its key or
 * id is part of how you create it (for example `localStorageDraft({ key })`).
 *
 * Methods are async so storage can be a server (see `@epochflow/trpc`).
 */
export interface DraftStorage {
  /** Loads the draft, or `null` when there is none. */
  load: () => Promise<DraftSnapshot | null>
  /** Saves the draft, replacing any previous one. */
  save: (snapshot: DraftSnapshot) => Promise<void>
  /** Deletes the draft. */
  clear: () => Promise<void>
}

/**
 * Upgrades values saved by an older draft version.
 *
 * @returns The upgraded values, or `null` to discard the draft.
 */
export type DraftMigration = (
  values: Record<string, unknown>,
  fromVersion: number
) => Record<string, unknown> | null

/** Draft configuration for `createFormFlow`. */
export interface DraftsConfig {
  /** Where to keep the draft. */
  storage: DraftStorage
  /**
   * Version of the draft format. Bump it when the form changes shape so old
   * drafts are migrated or discarded. Defaults to `1`.
   */
  version?: number
  /** Upgrades drafts saved with an older `version`. Without it they are discarded. */
  migrate?: DraftMigration
  /**
   * `auto` (default) restores the draft as soon as it loads. `prompt` keeps it
   * in `pendingDraft` until you call `restoreDraft()` or `discardDraft()`.
   */
  restore?: 'auto' | 'prompt'
  /** Milliseconds to wait after the last change before saving. Defaults to `1000`. */
  debounceMs?: number
}

/**
 * State of the draft connection.
 *
 * - `idle`: drafts are off, or the flow hasn't been hydrated yet
 * - `loading`: the saved draft is being loaded
 * - `ready`: loaded; changes are being saved
 * - `saving`: a save is in flight
 * - `error`: the last load or save failed (see `draftError`)
 */
export type DraftStatus = 'idle' | 'loading' | 'ready' | 'saving' | 'error'
