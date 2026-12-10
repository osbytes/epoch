import { createFormFlow } from '@epochflow/core'
import type { FieldErrors } from '@epochflow/core'
import { trpcDraftStorage } from '@epochflow/trpc'
import { OnboardingSchema } from './schema'
import type { OnboardingData } from './schema'
import { trpc } from './trpc'

/** Bump when the form changes shape; older drafts are then discarded. */
export const DRAFT_VERSION = 1

async function checkSlugIsFree(
  values: Partial<OnboardingData>
): Promise<FieldErrors<OnboardingData> | null> {
  if (values.urlSlug === undefined) return null
  const available = await trpc.workspace.isSlugAvailable.query({
    slug: values.urlSlug,
  })
  return available ? null : { urlSlug: ['That URL is already taken'] }
}

export const onboardingFlow = createFormFlow({
  schema: OnboardingSchema,
  steps: {
    workspace: {
      fields: ['workspaceName', 'urlSlug'],
      // Runs on the server after the schema passes for this step.
      validate: checkSlugIsFree,
    },
    team: ['teamSize', 'useCase'],
    invite: {
      fields: ['teammateEmails'],
      // Small teams skip straight to review.
      when: (values) => values.teamSize !== '1-5',
    },
    review: [],
  },
  drafts: {
    storage: trpcDraftStorage(trpc.drafts, { flowId: 'onboarding' }),
    version: DRAFT_VERSION,
    restore: 'prompt',
    debounceMs: 800,
  },
  submitTo: trpc.workspace.create,
})

/** The flow's type, for typed hooks: `useFormFlow<OnboardingFlow>()`. */
export type OnboardingFlow = typeof onboardingFlow
