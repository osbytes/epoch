import type { FieldErrors } from '../types'
import { FORM_ERROR_KEY } from '../types'
import type {
  StandardIssue,
  StandardPathSegment,
  StandardSchemaV1,
} from './standardSchema'

/** Outcome of validating the whole form. */
export type ValidationResult<TValues, TOutput> =
  | { success: true; data: TOutput }
  | { success: false; errors: FieldErrors<TValues> }

/**
 * Adapter that validates form values against a Standard Schema.
 *
 * @typeParam TValues - The schema's input type.
 * @typeParam TOutput - The schema's output type.
 */
export interface ValidationAdapter<TValues, TOutput> {
  /**
   * Validates only the given fields.
   *
   * @param fields - Field names to report errors for.
   * @param values - Current partial form values.
   * @returns Errors for those fields, or `null` if they are valid.
   */
  validateFields: (
    fields: readonly string[],
    values: Partial<TValues>
  ) => Promise<FieldErrors<TValues> | null>
  /**
   * Validates the entire form payload.
   *
   * @param values - Complete or partial form values.
   * @returns Parsed data on success, or errors on failure.
   */
  validateAll: (
    values: Partial<TValues>
  ) => Promise<ValidationResult<TValues, TOutput>>
}

function isPathSegment(segment: unknown): segment is StandardPathSegment {
  return typeof segment === 'object' && segment !== null && 'key' in segment
}

function issuePath(issue: StandardIssue): string {
  const segments = (issue.path ?? []).map((segment) =>
    String(isPathSegment(segment) ? segment.key : segment)
  )
  return segments.length > 0 ? segments.join('.') : FORM_ERROR_KEY
}

/**
 * Groups validation issues by dotted path.
 *
 * @param issues - Issues reported by the schema.
 * @returns Messages keyed by path; issues without a path go under `_form`.
 */
export function formatIssues<TValues>(
  issues: ReadonlyArray<StandardIssue>
): FieldErrors<TValues> {
  const formatted: Record<string, string[]> = {}

  for (const issue of issues) {
    const path = issuePath(issue)
    formatted[path] = [...(formatted[path] ?? []), issue.message]
  }

  return formatted
}

function belongsToFields(path: string, fields: readonly string[]): boolean {
  const rootField = path.split('.')[0] ?? ''
  return fields.includes(rootField)
}

/**
 * Creates a validation adapter for any Standard Schema.
 *
 * Step validation runs the whole schema and keeps only the issues whose
 * first path segment is one of the step's fields, so it works with any
 * validator, not only object schemas that support picking.
 *
 * @typeParam TValues - The schema's input type.
 * @typeParam TOutput - The schema's output type.
 * @param schema - The schema to validate against.
 * @returns A `ValidationAdapter` with per-step and full validation.
 */
export function standardSchemaAdapter<TValues, TOutput>(
  schema: StandardSchemaV1<TValues, TOutput>
): ValidationAdapter<TValues, TOutput> {
  async function validateAll(
    values: Partial<TValues>
  ): Promise<ValidationResult<TValues, TOutput>> {
    const result = await schema['~standard'].validate(values)
    if (result.issues === undefined) {
      return { success: true, data: result.value }
    }
    return { success: false, errors: formatIssues<TValues>(result.issues) }
  }

  async function validateFields(
    fields: readonly string[],
    values: Partial<TValues>
  ): Promise<FieldErrors<TValues> | null> {
    if (fields.length === 0) return null

    const result = await validateAll(values)
    if (result.success) return null

    const stepErrors: Record<string, string[]> = {}
    for (const [path, messages] of Object.entries(result.errors)) {
      if (messages !== undefined && belongsToFields(path, fields)) {
        stepErrors[path] = messages
      }
    }

    return Object.keys(stepErrors).length > 0 ? stepErrors : null
  }

  return { validateFields, validateAll }
}
