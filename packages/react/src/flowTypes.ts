import type { FlowState, FormFlow } from '@epochflow/core'

/**
 * What the hooks' type argument must be: a form flow, written `typeof flow`.
 * Only covariant members are listed, so every `FormFlow` fits.
 */
export interface AnyFormFlow {
  stepNames: readonly string[]
  hydrate: () => Promise<void>
}

interface FlowParts<TValues, TOutput, TStep extends string, TResult> {
  values: TValues
  output: TOutput
  step: TStep
  result: TResult
}

type InferFlowParts<TFlow> =
  TFlow extends FormFlow<
    infer TValues,
    infer TOutput,
    infer TStep,
    infer TResult
  >
    ? FlowParts<TValues, TOutput, TStep, TResult>
    : never

/** Form values type of a flow: `FlowValues<typeof flow>`. */
export type FlowValues<TFlow> = InferFlowParts<TFlow>['values']

/** Parsed output type of a flow's schema. */
export type FlowOutput<TFlow> = InferFlowParts<TFlow>['output']

/** Step-name union of a flow. */
export type FlowStep<TFlow> = InferFlowParts<TFlow>['step']

/** What a flow's submit resolves with. */
export type FlowResult<TFlow> = InferFlowParts<TFlow>['result']

/** State type of a flow's store. */
export type FlowStateOf<TFlow> = FlowState<
  FlowValues<TFlow>,
  FlowStep<TFlow>,
  FlowResult<TFlow>
>
