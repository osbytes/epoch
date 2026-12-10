import type {
  TRPCMutationProcedure,
  TRPCProcedureBuilder,
  TRPCQueryProcedure,
  TRPCUnsetMarker,
} from '@trpc/server'
// Type-only: the exact context type tRPC gives resolvers. Erased at runtime.
import type {
  Overwrite,
  Simplify,
} from '@trpc/server/unstable-core-do-not-import'
import type { DraftSnapshot } from '@epochflow/core'
import {
  createSaveInputParser,
  DEFAULT_MAX_BYTES,
  parseDraftKey,
} from './parsers'
import type {
  DraftKey,
  DraftStore,
  SaveDraftInput,
  SaveDraftResult,
} from './types'

/** The context a procedure's resolvers see, after its middlewares. */
export type DraftContext<TContext, TContextOverrides> = Simplify<
  Overwrite<TContext, TContextOverrides>
>

/** A procedure builder with no input or output set yet, such as `protectedProcedure`. */
export type BaseProcedure<TContext, TMeta, TContextOverrides, TErrorShape> =
  TRPCProcedureBuilder<
    TContext,
    TMeta,
    TContextOverrides,
    TRPCUnsetMarker,
    TRPCUnsetMarker,
    TRPCUnsetMarker,
    TRPCUnsetMarker,
    false,
    TErrorShape
  >

/** Options of {@link createDraftRouter}. */
export interface DraftRouterOptions<
  TContext,
  TMeta,
  TContextOverrides,
  TErrorShape,
> {
  /** The procedure to build on; use an authenticated one so drafts are per user. */
  procedure: BaseProcedure<TContext, TMeta, TContextOverrides, TErrorShape>
  /** Where drafts are kept. */
  store: DraftStore<DraftContext<TContext, TContextOverrides>>
  /** Largest accepted draft, in bytes of JSON. Defaults to 100 000. */
  maxBytes?: number
}

/**
 * The draft procedures. A type alias rather than an interface so it fits
 * tRPC's router record, which needs an index signature.
 */
export type DraftRouterRecord<TMeta, TErrorShape> = {
  load: TRPCQueryProcedure<{
    input: DraftKey
    output: DraftSnapshot | null
    meta: TMeta
    errorShape: TErrorShape
  }>
  save: TRPCMutationProcedure<{
    input: SaveDraftInput
    output: SaveDraftResult
    meta: TMeta
    errorShape: TErrorShape
  }>
  clear: TRPCMutationProcedure<{
    input: DraftKey
    output: void
    meta: TMeta
    errorShape: TErrorShape
  }>
}

/**
 * Builds `load`, `save` and `clear` procedures that keep form drafts on the
 * server, so users can resume on any device. Mount the result in your router:
 * `drafts: createDraftRouter({ procedure: protectedProcedure, store })`.
 *
 * Drafts may hold partial or invalid values; only their shape and size are
 * checked. When two devices save, the draft with the newest `updatedAt` wins.
 *
 * @param options - The procedure to build on, the draft store and a size limit.
 * @returns A router record with `load`, `save` and `clear`.
 */
export function createDraftRouter<
  TContext,
  TMeta,
  TContextOverrides,
  TErrorShape,
>(
  options: DraftRouterOptions<TContext, TMeta, TContextOverrides, TErrorShape>
): DraftRouterRecord<TMeta, TErrorShape> {
  const { procedure, store } = options
  const parseSaveInput = createSaveInputParser(
    options.maxBytes ?? DEFAULT_MAX_BYTES
  )

  return {
    load: procedure
      .input(parseDraftKey)
      .query(({ ctx, input }) => store.get(ctx, input)),
    save: procedure
      .input(parseSaveInput)
      .mutation(async ({ ctx, input }): Promise<SaveDraftResult> => {
        const { snapshot, ...key } = input
        const stored = await store.get(ctx, key)
        if (stored !== null && stored.updatedAt > snapshot.updatedAt) {
          return { saved: false, updatedAt: stored.updatedAt }
        }
        await store.set(ctx, key, snapshot)
        return { saved: true, updatedAt: snapshot.updatedAt }
      }),
    clear: procedure
      .input(parseDraftKey)
      .mutation(({ ctx, input }) => store.delete(ctx, input)),
  }
}
