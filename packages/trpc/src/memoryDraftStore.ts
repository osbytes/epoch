import type { DraftSnapshot } from '@epochflow/core'
import type { DraftKey, DraftStore } from './types'

/** Options of {@link memoryDraftStore}. */
export interface MemoryDraftStoreOptions<TContext> {
  /** Returns whose drafts a request may see, for example the user's id. */
  scope?: (ctx: TContext) => string
}

/** A {@link DraftStore} kept in memory, with a count for tests. */
export interface MemoryDraftStore<TContext> extends DraftStore<TContext> {
  /** Number of stored drafts. */
  size: () => number
}

/**
 * Keeps drafts in a `Map`. For tests, demos and single-process development
 * servers: drafts are lost on restart and not shared between processes.
 *
 * @param options - How to scope drafts to a user.
 * @returns A {@link MemoryDraftStore}.
 */
export function memoryDraftStore<TContext = unknown>(
  options: MemoryDraftStoreOptions<TContext> = {}
): MemoryDraftStore<TContext> {
  const drafts = new Map<string, DraftSnapshot>()
  const scope = options.scope ?? (() => '')

  function toKey(ctx: TContext, key: DraftKey): string {
    return JSON.stringify([scope(ctx), key.flowId, key.draftId])
  }

  return {
    get: async (ctx, key) => drafts.get(toKey(ctx, key)) ?? null,
    set: async (ctx, key, snapshot) => {
      drafts.set(toKey(ctx, key), snapshot)
    },
    delete: async (ctx, key) => {
      drafts.delete(toKey(ctx, key))
    },
    size: () => drafts.size,
  }
}
