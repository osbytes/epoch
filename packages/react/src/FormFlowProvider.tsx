import React, { createContext, useContext, useEffect } from 'react'
import type { FormFlow } from '@epochflow/core'

const FormFlowContext = createContext<unknown>(null)

function hasProperty<K extends string>(
  obj: object,
  key: K
): obj is Record<K, unknown> {
  return key in obj
}

function isFormFlow<TValues>(value: unknown): value is FormFlow<TValues> {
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
 * @typeParam TValues - The form values type.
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
 * Low-level hook that returns the flow instance from the nearest `FormFlowProvider`.
 *
 * @typeParam TValues - The form values type.
 * @returns The `FormFlow` instance.
 * @throws If called outside of a `FormFlowProvider`.
 */
export function useFormFlowContext<TValues>(): FormFlow<TValues> {
  const context = useContext(FormFlowContext)

  if (!isFormFlow<TValues>(context)) {
    throw new Error('useFormFlowContext must be used within a FormFlowProvider')
  }

  return context
}
