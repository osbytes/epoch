import React, { createContext, useContext, useEffect } from 'react'
import type { FormFlow } from '@epochflow/core'
import type {
  AnyFormFlow,
  FlowOutput,
  FlowResult,
  FlowStep,
  FlowValues,
} from './flowTypes'

const FormFlowContext = createContext<unknown>(null)

function hasProperty<TKey extends string>(
  value: object,
  key: TKey
): value is Record<TKey, unknown> {
  return key in value
}

/**
 * Checks that a value is a form flow. The type arguments are not checked at
 * runtime: callers state which flow they expect (`useFormFlow<typeof flow>()`).
 *
 * @param value - The value to check.
 * @returns Whether the value is a `FormFlow`.
 */
export function isFormFlow<TValues, TOutput, TStep extends string, TResult>(
  value: unknown
): value is FormFlow<TValues, TOutput, TStep, TResult> {
  if (value === null || typeof value !== 'object') return false
  if (
    !hasProperty(value, 'store') ||
    !hasProperty(value, 'stepNames') ||
    !hasProperty(value, 'hydrate') ||
    !hasProperty(value, 'next')
  ) {
    return false
  }
  return (
    typeof value.next === 'function' &&
    typeof value.hydrate === 'function' &&
    Array.isArray(value.stepNames)
  )
}

/**
 * Provides a form flow instance to all descendant components via React context.
 *
 * Loads the flow's saved draft in an effect, so it only runs in the browser
 * and server rendering never touches storage.
 *
 * @param props - React children and the flow instance to share.
 * @returns A React provider element.
 */
export function FormFlowProvider<
  TValues,
  TOutput,
  TStep extends string,
  TResult,
>({
  children,
  flow,
}: {
  children: React.ReactNode
  flow: FormFlow<TValues, TOutput, TStep, TResult>
}): JSX.Element {
  useEffect(() => {
    // Load failures land in state (draftStatus / draftError), not here.
    void flow.hydrate()
  }, [flow])

  return (
    <FormFlowContext.Provider value={flow}>{children}</FormFlowContext.Provider>
  )
}

/**
 * Returns the flow from the nearest `FormFlowProvider`, or `null`.
 *
 * @returns The provided value, unchecked.
 */
export function useProvidedFlow(): unknown {
  return useContext(FormFlowContext)
}

/**
 * Low-level hook that returns the flow instance from the nearest
 * `FormFlowProvider`, typed as the flow you name: `useFormFlowContext<typeof flow>()`.
 *
 * @typeParam TFlow - The flow's type (`typeof flow`).
 * @returns The `FormFlow` instance.
 * @throws If called outside of a `FormFlowProvider`.
 */
export function useFormFlowContext<
  TFlow extends AnyFormFlow = FormFlow,
>(): FormFlow<
  FlowValues<TFlow>,
  FlowOutput<TFlow>,
  FlowStep<TFlow>,
  FlowResult<TFlow>
> {
  const context = useProvidedFlow()
  if (
    !isFormFlow<
      FlowValues<TFlow>,
      FlowOutput<TFlow>,
      FlowStep<TFlow>,
      FlowResult<TFlow>
    >(context)
  ) {
    throw new Error('useFormFlowContext must be used within a FormFlowProvider')
  }
  return context
}
