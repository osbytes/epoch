/**
 * Pure navigation helpers over an ordered list of steps.
 *
 * The current step itself lives in the flow's store, so there is a single
 * source of truth; these functions only answer "where can we go from here".
 * Each accepts an optional `isActive` predicate so inactive (branched-out)
 * steps are skipped.
 */

function alwaysActive(): boolean {
  return true
}

/**
 * Returns the first active step after `currentStep`.
 *
 * @param steps - Ordered step names.
 * @param currentStep - The step the user is on.
 * @param isActive - Whether a step is part of the flow. Defaults to all steps.
 * @returns The next active step, or `null` at the end or if `currentStep` is unknown.
 */
export function getNextStep<TStep extends string>(
  steps: readonly TStep[],
  currentStep: TStep,
  isActive: (stepName: TStep) => boolean = alwaysActive
): TStep | null {
  const index = steps.indexOf(currentStep)
  if (index < 0) return null
  return steps.slice(index + 1).find(isActive) ?? null
}

/**
 * Returns the last active step before `currentStep`.
 *
 * @param steps - Ordered step names.
 * @param currentStep - The step the user is on.
 * @param isActive - Whether a step is part of the flow. Defaults to all steps.
 * @returns The previous active step, or `null` at the start or if `currentStep` is unknown.
 */
export function getPreviousStep<TStep extends string>(
  steps: readonly TStep[],
  currentStep: TStep,
  isActive: (stepName: TStep) => boolean = alwaysActive
): TStep | null {
  const index = steps.indexOf(currentStep)
  if (index <= 0) return null
  return steps.slice(0, index).reverse().find(isActive) ?? null
}

/**
 * Whether no active step comes after `currentStep`.
 *
 * @param steps - Ordered step names.
 * @param currentStep - The step the user is on.
 * @param isActive - Whether a step is part of the flow. Defaults to all steps.
 * @returns `true` when `currentStep` is known and nothing active follows it.
 */
export function isLastStep<TStep extends string>(
  steps: readonly TStep[],
  currentStep: TStep,
  isActive: (stepName: TStep) => boolean = alwaysActive
): boolean {
  return (
    steps.includes(currentStep) &&
    getNextStep(steps, currentStep, isActive) === null
  )
}
