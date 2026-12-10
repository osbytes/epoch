import { createFormFlow, localStorageDraft } from '@epochflow/core'
import { OnboardingSchema } from './schema'
import { trpc } from './mockTrpc'

export const onboardingFlow = createFormFlow({
  schema: OnboardingSchema,
  steps: {
    workspace: ['workspaceName', 'urlSlug'],
    team: ['teamSize', 'useCase'],
    invite: ['teammateEmails'],
    review: [],
  },
  drafts: {
    storage: localStorageDraft({ key: 'onboarding-draft' }),
    restore: 'prompt',
    debounceMs: 800,
  },
  mutation: trpc.workspace.create,
})
