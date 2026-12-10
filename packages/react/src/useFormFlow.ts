import { useCallback, useSyncExternalStore } from 'react'
import type { FieldErrors, FieldKey, FlowState } from '@epochflow/core'
import { useFormFlowContext } from './FormFlowProvider'

/**
 * Return type of the {@link useFormFlow} hook: the flow's state plus its actions.
 *
 * @typeParam TValues - The form values type.
 */
export interface UseFormFlowReturn<TValues> extends FlowState<TValues> {
  /** Advances to the next step. */
  next: () => string | null
  /** Goes back to the previous step. */
  back: () => string | null
  /** Jumps directly to a named step. */
  goTo: (stepName: string) => string | null
  /** Whether the user can advance to the next step. */
  canNext: boolean
  /** Whether the user can go back to the previous step. */
  canBack: boolean
  /** Whether the user is on the final step and can submit. */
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
  const goTo = useCallback((stepName: string) => flow.goTo(stepName), [flow])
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
