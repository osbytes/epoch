import type {
  FieldErrors,
  FieldKey,
  StepConfig,
  StepDefinition,
} from '../types'

function isFieldList<TValues>(
  step: StepConfig<TValues>
): step is readonly FieldKey<TValues>[] {
  return Array.isArray(step)
}

/**
 * Turns the short array form of a step into a full definition.
 *
 * @param step - A field list or a step definition.
 * @returns The step as a {@link StepDefinition}.
 */
export function toStepDefinition<TValues>(
  step: StepConfig<TValues>
): StepDefinition<TValues> {
  return isFieldList(step) ? { fields: step } : step
}

/**
 * Whether a step is part of the flow for the given values.
 *
 * @param step - The step definition.
 * @param values - Current form values.
 * @returns `true` unless the step's `when` returns `false`.
 */
export function isStepActive<TValues>(
  step: StepDefinition<TValues>,
  values: Partial<TValues>
): boolean {
  return step.when === undefined || step.when(values)
}

/**
 * Merges several error maps; later maps add messages to earlier ones.
 *
 * @param errorMaps - Error maps, `null` or `undefined` entries are skipped.
 * @returns The merged errors, or `null` when there are none.
 */
export function mergeErrors<TValues>(
  ...errorMaps: Array<FieldErrors<TValues> | null | undefined>
): FieldErrors<TValues> | null {
  const merged: Record<string, string[]> = {}

  for (const errorMap of errorMaps) {
    for (const [path, messages] of Object.entries(errorMap ?? {})) {
      if (messages !== undefined && messages.length > 0) {
        merged[path] = [...(merged[path] ?? []), ...messages]
      }
    }
  }

  return Object.keys(merged).length > 0 ? merged : null
}
