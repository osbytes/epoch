import type { DraftSnapshot } from '@epochflow/core'

/** Identifies one draft of one user. */
export interface DraftKey {
  /** Which form, for example `'onboarding'`. */
  flowId: string
  /** Which draft of that form; `'default'` unless the user can have several. */
  draftId: string
}

/** Input of the `save` procedure. */
export interface SaveDraftInput extends DraftKey {
  snapshot: DraftSnapshot
}

/** Output of the `save` procedure. */
export interface SaveDraftResult {
  /** `false` when a newer draft was already stored, which is kept. */
  saved: boolean
  /** `updatedAt` of the draft that is now stored. */
  updatedAt: number
}

/**
 * Where the server keeps drafts: a database table, Redis, KV, ...
 *
 * Every call gets the tRPC context, so drafts can be scoped to the
 * signed-in user (for example by `ctx.user.id`).
 *
 * @typeParam TContext - The context of the procedure the draft router uses.
 */
export interface DraftStore<TContext> {
  get: (ctx: TContext, key: DraftKey) => Promise<DraftSnapshot | null>
  set: (ctx: TContext, key: DraftKey, snapshot: DraftSnapshot) => Promise<void>
  delete: (ctx: TContext, key: DraftKey) => Promise<void>
}
