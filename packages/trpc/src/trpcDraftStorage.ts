import { parseDraftSnapshot } from '@epochflow/core'
import type { DraftStorage } from '@epochflow/core'
import type { DraftKey, SaveDraftInput } from './types'

/**
 * The client side of {@link createDraftRouter}'s procedures, such as
 * `trpc.drafts` from a tRPC client. Matched by shape.
 */
export interface DraftProceduresClient {
  load: { query: (input: DraftKey) => Promise<unknown> }
  save: { mutate: (input: SaveDraftInput) => Promise<unknown> }
  clear: { mutate: (input: DraftKey) => Promise<unknown> }
}

/** Options of {@link trpcDraftStorage}. */
export interface TrpcDraftStorageOptions {
  /** Which form, for example `'onboarding'`. */
  flowId: string
  /** Which draft of that form. Defaults to `'default'`. */
  draftId?: string
}

/**
 * A {@link DraftStorage} that keeps the draft on your server through the
 * procedures from `createDraftRouter`. Pass it as `drafts.storage`.
 *
 * @param client - The draft procedures on a tRPC client, e.g. `trpc.drafts`.
 * @param options - Which form and draft this storage holds.
 * @returns A `DraftStorage` for `createFormFlow`.
 */
export function trpcDraftStorage(
  client: DraftProceduresClient,
  options: TrpcDraftStorageOptions
): DraftStorage {
  const key: DraftKey = {
    flowId: options.flowId,
    draftId: options.draftId ?? 'default',
  }
  return {
    // A malformed response is treated as no draft rather than crashing.
    load: async () => parseDraftSnapshot(await client.load.query(key)),
    save: async (snapshot) => {
      await client.save.mutate({ ...key, snapshot })
    },
    clear: async () => {
      await client.clear.mutate(key)
    },
  }
}
