import { useCallback, useSyncExternalStore } from 'react'
import type {
  FieldErrors,
  FieldKey,
  FlowState,
  GoToOptions,
  NavigationResult,
} from '@epochflow/core'
import { useFormFlowContext } from './FormFlowProvider'

/**
 * Return type of the {@link useFormFlow} hook: the flow's state plus its actions.
 *
 * @typeParam TValues - The form values type.
 */
export interface UseFormFlowReturn<TValues> extends FlowState<TValues> {
  /** Validates the current step, then moves to the next active step. */
  next: () => Promise<NavigationResult<TValues>>
  /** Goes back to the previous active step. */
  back: () => string | null
  /** Jumps to a step, validating the steps before it when jumping forward. */
  goTo: (
    stepName: string,
    options?: GoToOptions
  ) => Promise<NavigationResult<TValues>>
  /** Whether there is an active step after the current one. */
  canNext: boolean
  /** Whether there is an active step before the current one. */
  canBack: boolean
  /** Whether the user is on the last active step and can submit. */
  canSubmit: boolean
  /** Merges new values into the existing form state. */
  setValues: (values: Partial<TValues>) => void
  /** Sets a single field. */
  setValue: <TField extends FieldKey<TValues>>(
    field: TField,
    value: TValues[TField]
  ) => void
  /** Validates fields for the current step only. */
  validateCurrentStep: () => Promise<FieldErrors<TValues> | null>
  /** Validates the entire form. */
  validateAll: () => Promise<FieldErrors<TValues> | null>
  /** Validates all fields and calls the configured mutation if valid. */
  submit: () => Promise<unknown>
  /** Clears values, errors, progress and the saved draft. */
  reset: () => void
}

/**
 * Primary React hook for consuming a form flow.
 *
 * Returns the current state, navigation helpers, validation, and submit
 * bound to the nearest {@link FormFlowProvider}.
 *
 * @typeParam TValues - The form values type.
 * @returns Reactive form flow state and actions.
 */
export function useFormFlow<
  TValues = Record<string, unknown>,
>(): UseFormFlowReturn<TValues> {
  const flow = useFormFlowContext<TValues>()

  const state = useSyncExternalStore(
    flow.store.subscribe,
    flow.store.getState,
    flow.store.getState
  )

  const next = useCallback(() => flow.next(), [flow])
  const back = useCallback(() => flow.back(), [flow])
  const goTo = useCallback(
    (stepName: string, options?: GoToOptions) => flow.goTo(stepName, options),
    [flow]
  )
  const setValues = useCallback(
    (values: Partial<TValues>) => flow.setValues(values),
    [flow]
  )
  const validateCurrentStep = useCallback(
    () => flow.validateCurrentStep(),
    [flow]
  )
  const validateAll = useCallback(() => flow.validateAll(), [flow])
  const submit = useCallback(() => flow.submit(), [flow])
  const reset = useCallback(() => flow.reset(), [flow])

  return {
    ...state,
    next,
    back,
    goTo,
    canNext: flow.canNext(),
    canBack: flow.canBack(),
    canSubmit: flow.canSubmit(),
    setValues,
    setValue: flow.setValue,
    validateCurrentStep,
    validateAll,
    submit,
    reset,
  }
}
