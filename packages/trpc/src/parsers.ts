import { parseDraftSnapshot } from '@epochflow/core'
import type { DraftKey, SaveDraftInput } from './types'

/** Longest accepted `flowId` or `draftId`. */
export const MAX_ID_LENGTH = 200

/** Default size limit for a saved draft, in bytes of JSON. */
export const DEFAULT_MAX_BYTES = 100_000

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readId(input: Record<string, unknown>, field: string): string {
  const value = input[field]
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > MAX_ID_LENGTH
  ) {
    throw new Error(
      `${field} must be a string of 1 to ${MAX_ID_LENGTH} characters.`
    )
  }
  return value
}

/**
 * Parses the input of the `load` and `clear` procedures.
 *
 * @param raw - Untrusted input from the client.
 * @returns The draft key.
 * @throws If `flowId` or `draftId` is missing or invalid.
 */
export function parseDraftKey(raw: unknown): DraftKey {
  if (!isRecord(raw)) throw new Error('Expected { flowId, draftId }.')
  return { flowId: readId(raw, 'flowId'), draftId: readId(raw, 'draftId') }
}

/**
 * Creates the input parser of the `save` procedure. Values are not checked
 * against the form's schema: a draft is allowed to be partial or invalid.
 *
 * @param maxBytes - Largest accepted draft, in bytes of JSON.
 * @returns A parser that returns the save input or throws.
 */
export function createSaveInputParser(
  maxBytes: number
): (raw: unknown) => SaveDraftInput {
  const encoder = new TextEncoder()
  return (raw) => {
    const key = parseDraftKey(raw)
    const snapshot = isRecord(raw) ? parseDraftSnapshot(raw['snapshot']) : null
    if (snapshot === null) {
      throw new Error(
        'Expected snapshot: { version, step, values, updatedAt }.'
      )
    }
    const size = encoder.encode(JSON.stringify(snapshot)).length
    if (size > maxBytes) {
      throw new Error(`Draft is ${size} bytes; the limit is ${maxBytes}.`)
    }
    return { ...key, snapshot }
  }
}
