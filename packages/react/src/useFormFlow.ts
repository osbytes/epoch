import { useCallback } from 'react'
import type {
  FieldErrors,
  FieldKey,
  FlowState,
  FormFlow,
  GoToOptions,
  NavigationResult,
} from '@epochflow/core'
import { isFormFlow, useProvidedFlow } from './FormFlowProvider'
import type {
  AnyFormFlow,
  FlowResult,
  FlowStateOf,
  FlowStep,
  FlowValues,
} from './flowTypes'
import { useStoreSelector } from './useStoreSelector'

/**
 * Return type of the {@link useFormFlow} hook: the flow's state plus its actions.
 *
 * @typeParam TValues - The form values type.
 * @typeParam TStep - The step-name union.
 * @typeParam TResult - What submit resolves with.
 */
export interface UseFormFlowReturn<
  TValues = Record<string, unknown>,
  TStep extends string = string,
  TResult = unknown,
> extends FlowState<TValues, TStep, TResult> {
  /** Validates the current step, then moves to the next active step. */
  next: () => Promise<NavigationResult<TValues, TStep>>
  /** Goes back to the previous active step. */
  back: () => TStep | null
  /** Jumps to a step, validating the steps before it when jumping forward. */
  goTo: (
    stepName: TStep,
    options?: GoToOptions
  ) => Promise<NavigationResult<TValues, TStep>>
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
  /** Validates all fields and submits if valid; resolves with the result or `null`. */
  submit: () => Promise<TResult | null>
  /** Clears values, errors, progress and the saved draft. */
  reset: () => void
}

/** {@link UseFormFlowReturn} for a flow type: `UseFormFlowReturnOf<typeof flow>`. */
export type UseFormFlowReturnOf<TFlow> = UseFormFlowReturn<
  FlowValues<TFlow>,
  FlowStep<TFlow>,
  FlowResult<TFlow>
>

type FlowActions<TValues, TStep extends string, TResult> = Omit<
  UseFormFlowReturn<TValues, TStep, TResult>,
  keyof FlowState
>

function selectState(state: FlowState): FlowState | null {
  return state
}

function selectNothing(): null {
  return null
}

function useFlowActions<TValues, TOutput, TStep extends string, TResult>(
  flow: FormFlow<TValues, TOutput, TStep, TResult>
): FlowActions<TValues, TStep, TResult> {
  const next = useCallback(() => flow.next(), [flow])
  const back = useCallback(() => flow.back(), [flow])
  const goTo = useCallback(
    (stepName: TStep, options?: GoToOptions) => flow.goTo(stepName, options),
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

/**
 * Primary React hook for a form flow.
 *
 * - `useFormFlow<typeof flow>()` reads the flow from the nearest
 *   {@link FormFlowProvider}, typed from the flow.
 * - `useFormFlow(flow)` uses the flow you pass; no provider needed.
 * - `useFormFlow(flow, selector)` returns only the selected slice and
 *   re-renders only when it changes (shallow equality).
 *
 * @param flow - Optional flow; defaults to the provided one.
 * @param selector - Optional function picking a slice of the state.
 * @returns State and actions, or the selected slice.
 * @throws If no flow is passed and there is no provider.
 */
export function useFormFlow<
  TFlow extends AnyFormFlow = FormFlow,
>(): UseFormFlowReturnOf<TFlow>
export function useFormFlow<TFlow extends AnyFormFlow>(
  flow: TFlow
): UseFormFlowReturnOf<TFlow>
export function useFormFlow<TFlow extends AnyFormFlow, TSelected>(
  flow: TFlow,
  selector: (state: FlowStateOf<TFlow>) => TSelected
): TSelected
export function useFormFlow(
  flow?: AnyFormFlow,
  selector?: (state: FlowState) => unknown
): unknown {
  const provided = useProvidedFlow()
  const activeFlow = flow ?? provided
  if (
    !isFormFlow<Record<string, unknown>, unknown, string, unknown>(activeFlow)
  ) {
    throw new Error(
      'useFormFlow needs a flow: pass one, or use it within a FormFlowProvider'
    )
  }
  // Both subscriptions always run (hooks can't be conditional); the unused
  // one selects a constant, so it never triggers a re-render.
  const state = useStoreSelector(
    activeFlow.store,
    selector === undefined ? selectState : selectNothing
  )
  const selected = useStoreSelector(activeFlow.store, selector ?? selectNothing)
  const actions = useFlowActions(activeFlow)
  if (selector !== undefined || state === null) return selected
  return { ...state, ...actions }
}
