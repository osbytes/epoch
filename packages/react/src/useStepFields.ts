import { useCallback } from 'react'
import type { FlowState, FormFlow } from '@epochflow/core'
import { useFormFlowContext } from './FormFlowProvider'
import type { AnyFormFlow, FlowStep } from './flowTypes'
import { useStoreSelector } from './useStoreSelector'

/**
 * Return type of the {@link useStepFields} hook.
 */
export interface UseStepFieldsReturn {
  /** Field names assigned to this step. */
  fields: string[]
  /** Whether this is the current step. */
  isCurrent: boolean
  /** Whether the user has already visited this step. */
  isVisited: boolean
  /** Whether the step's `when` condition passes for the current values. */
  isActive: boolean
}

interface StepStatus {
  isCurrent: boolean
  isVisited: boolean
  isActive: boolean
}

/**
 * Returns metadata about a specific step without exposing the full form
 * state. Re-renders only when this step's status changes, so it suits step
 * indicators.
 *
 * @typeParam TFlow - The flow's type (`typeof flow`), to type `stepName`.
 * @param stepName - The name of the step to inspect.
 * @returns Field list and current, visited and active status for the step.
 */
export function useStepFields<TFlow extends AnyFormFlow = FormFlow>(
  stepName: FlowStep<TFlow>
): UseStepFieldsReturn {
  const flow = useFormFlowContext()

  const selectStatus = useCallback(
    (state: FlowState): StepStatus => ({
      isCurrent: state.currentStep === stepName,
      isVisited: state.visitedSteps.includes(stepName),
      isActive: state.activeSteps.includes(stepName),
    }),
    [stepName]
  )
  const status = useStoreSelector(flow.store, selectStatus)

  const fields = flow.stepNames.includes(stepName)
    ? [...flow.getStepFields(stepName)]
    : []

  return { fields, ...status }
}
