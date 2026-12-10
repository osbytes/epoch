import type { DraftSnapshot } from './types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Checks that untrusted data (from storage or a server) is a draft snapshot.
 *
 * @param raw - Parsed JSON or any other value.
 * @returns The snapshot, or `null` when the shape is wrong.
 */
export function parseDraftSnapshot(raw: unknown): DraftSnapshot | null {
  if (!isRecord(raw)) return null

  const { version, step, values, updatedAt } = raw
  if (
    typeof version !== 'number' ||
    typeof step !== 'string' ||
    !isRecord(values) ||
    typeof updatedAt !== 'number'
  ) {
    return null
  }

  return { version, step, values, updatedAt }
}
