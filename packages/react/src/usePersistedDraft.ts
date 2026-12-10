import { useCallback, useSyncExternalStore } from 'react'
import type { DraftSnapshot, DraftStatus } from '@epochflow/core'
import { useFormFlowContext } from './FormFlowProvider'

/**
 * Return type of the {@link usePersistedDraft} hook.
 */
export interface UsePersistedDraftReturn {
  /** State of the draft connection (`idle`, `loading`, `ready`, `saving`, `error`). */
  draftStatus: DraftStatus
  /** A loaded draft waiting for a decision (in `prompt` restore mode). */
  pendingDraft: DraftSnapshot | null
  /** Shortcut for `pendingDraft !== null`: show a "restore your draft?" prompt. */
  hasPendingDraft: boolean
  /** When the draft was last saved, in milliseconds since the epoch. */
  lastSavedAt: number | null
  /** Error from the last draft load or save, if any. */
  draftError: Error | null
  /** Applies the pending draft. */
  restoreDraft: () => void
  /** Drops the pending draft and deletes the saved one. */
  discardDraft: () => Promise<void>
  /** Saves now instead of waiting for the debounce. */
  flushDraft: () => Promise<void>
}

/**
 * Draft status and actions, for building "Saved" indicators and
 * "restore your draft?" prompts.
 *
 * Only does something when `drafts` is configured in `createFormFlow`.
 *
 * @returns Draft status plus restore, discard and flush actions.
 */
export function usePersistedDraft(): UsePersistedDraftReturn {
  const flow = useFormFlowContext()

  const state = useSyncExternalStore(
    flow.store.subscribe,
    flow.store.getState,
    flow.store.getState
  )

  const restoreDraft = useCallback(() => flow.restoreDraft(), [flow])
  const discardDraft = useCallback(() => flow.discardDraft(), [flow])
  const flushDraft = useCallback(() => flow.flushDraft(), [flow])

  return {
    draftStatus: state.draftStatus,
    pendingDraft: state.pendingDraft,
    hasPendingDraft: state.pendingDraft !== null,
    lastSavedAt: state.lastSavedAt,
    draftError: state.draftError,
    restoreDraft,
    discardDraft,
    flushDraft,
  }
}
