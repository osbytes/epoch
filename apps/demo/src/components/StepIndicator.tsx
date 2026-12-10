import { useCallback } from 'react'
import { useFormFlow } from '@epochflow/react'
import type { FlowStep } from '@epochflow/react'
import type { OnboardingFlow } from '../flow'
import { onboardingFlow } from '../flow'

type OnboardingStep = FlowStep<OnboardingFlow>

const STEP_LABELS: Record<OnboardingStep, string> = {
  workspace: 'Workspace',
  team: 'Team',
  invite: 'Invite',
  review: 'Review',
}

function circleClass(isCurrent: boolean, isCompleted: boolean): string {
  if (isCurrent) return 'bg-blue-600 text-white ring-4 ring-blue-100'
  if (isCompleted) return 'bg-green-500 text-white'
  return 'bg-gray-200 text-gray-500 hover:bg-gray-300'
}

function labelClass(isCurrent: boolean, isCompleted: boolean): string {
  if (isCurrent) return 'text-blue-600'
  if (isCompleted) return 'text-green-600'
  return 'text-gray-400'
}

export function StepIndicator(): JSX.Element {
  // Only this slice: the indicator doesn't re-render on every keystroke.
  const { currentStep, visitedSteps, activeSteps } = useFormFlow(
    onboardingFlow,
    (state) => ({
      currentStep: state.currentStep,
      visitedSteps: state.visitedSteps,
      // Steps hidden by `when` (Invite, for teams of 1-5) drop out.
      activeSteps: state.activeSteps,
    })
  )

  // goTo validates the steps in between, so users can't skip ahead.
  const jumpTo = useCallback((step: OnboardingStep): void => {
    void onboardingFlow.goTo(step)
  }, [])

  const currentIndex = activeSteps.indexOf(currentStep)

  return (
    <nav aria-label="Progress" className="w-full">
      <ol className="flex items-center w-full">
        {activeSteps.map((step, index) => {
          const isCompleted =
            visitedSteps.includes(step) && step !== currentStep
          const isCurrent = step === currentStep

          return (
            <li
              key={step}
              className={`flex items-center ${
                index < activeSteps.length - 1 ? 'flex-1' : ''
              }`}
            >
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  data-testid={`step-indicator-${step}`}
                  onClick={() => jumpTo(step)}
                  className={`flex items-center justify-center w-8 h-8 rounded-full text-sm font-semibold transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-blue-500 ${circleClass(isCurrent, isCompleted)}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-label={`Go to ${STEP_LABELS[step]}`}
                >
                  {isCompleted ? (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  ) : (
                    <span>{index + 1}</span>
                  )}
                </button>
                <span
                  className={`mt-2 text-xs font-medium transition-colors duration-300 ${labelClass(isCurrent, isCompleted)}`}
                >
                  {STEP_LABELS[step]}
                </span>
              </div>
              {index < activeSteps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-2 transition-colors duration-300 ${
                    index < currentIndex ? 'bg-green-500' : 'bg-gray-200'
                  }`}
                />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
