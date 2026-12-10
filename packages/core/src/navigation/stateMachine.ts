/**
 * Pure navigation helpers over an ordered list of steps.
 *
 * The current step itself lives in the flow's store, so there is a single
 * source of truth; these functions only answer "where can we go from here".
 */

/**
 * Returns the step after `currentStep`.
 *
 * @param steps - Ordered step names.
 * @param currentStep - The step the user is on.
 * @returns The next step, or `null` at the end or if `currentStep` is unknown.
 */
export function getNextStep<TStep extends string>(
  steps: readonly TStep[],
  currentStep: TStep
): TStep | null {
  const index = steps.indexOf(currentStep)
  if (index < 0) return null
  return steps[index + 1] ?? null
}

/**
 * Returns the step before `currentStep`.
 *
 * @param steps - Ordered step names.
 * @param currentStep - The step the user is on.
 * @returns The previous step, or `null` at the start or if `currentStep` is unknown.
 */
export function getPreviousStep<TStep extends string>(
  steps: readonly TStep[],
  currentStep: TStep
): TStep | null {
  const index = steps.indexOf(currentStep)
  if (index <= 0) return null
  return steps[index - 1] ?? null
}

/**
 * Whether `currentStep` is the last step.
 *
 * @param steps - Ordered step names.
 * @param currentStep - The step the user is on.
 * @returns `true` when there is no step after it.
 */
export function isLastStep<TStep extends string>(
  steps: readonly TStep[],
  currentStep: TStep
): boolean {
  return steps.length > 0 && steps[steps.length - 1] === currentStep
}
