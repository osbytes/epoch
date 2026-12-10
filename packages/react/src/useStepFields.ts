import { useSyncExternalStore } from 'react'
import { useFormFlowContext } from './FormFlowProvider'

/**
 * Return type of the {@link useStepFields} hook.
 */
export interface UseStepFieldsReturn {
  /** Field names assigned to this step. */
  fields: string[]
  /** Whether this step is currently active. */
  isCurrent: boolean
  /** Whether the user has already visited this step. */
  isVisited: boolean
}

/**
 * Returns metadata about a specific step without exposing the full form state.
 *
 * Useful for building step indicators or conditional UI.
 *
 * @param stepName - The name of the step to inspect.
 * @returns Field list, current status, and visited status for the step.
 */
export function useStepFields(stepName: string): UseStepFieldsReturn {
  const flow = useFormFlowContext()

  const state = useSyncExternalStore(
    flow.store.subscribe,
    flow.store.getState,
    flow.store.getState
  )

  const fields = flow.stepNames.includes(stepName)
    ? [...flow.getStepFields(stepName)]
    : []

  return {
    fields,
    isCurrent: state.currentStep === stepName,
    isVisited: state.visitedSteps.includes(stepName),
  }
}
