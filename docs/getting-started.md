# Getting Started with Epoch Flow

> A step-by-step guide from zero to your first multi-step form.

---

## Prerequisites

- Node.js 20 or later
- A React 18+ project (Vite, Next.js, Remix, etc.)
- A Zod schema defining your form shape

## Installation

```bash
npm install @epochflow/react zod react react-dom
# or
pnpm add @epochflow/react zod react react-dom
```

`@epochflow/core` is included automatically as a dependency.

To keep drafts on your server with tRPC v11, also install `@epochflow/trpc` (see [Server Drafts](./server-drafts.md)):

```bash
pnpm add @epochflow/trpc @trpc/server @trpc/client
```

### Compatibility

| Package | Supported versions |
|---------|--------------------|
| React | `^18.0.0 \| ^19.0.0` |
| Validator | Any [Standard Schema](https://standardschema.dev): Zod `^3.24` or `^4`, Valibot, ArkType |
| tRPC | `submitTo`: any version; `@epochflow/trpc`: `^11.0.0` (optional) |

> **React Server Components (RSC):** Epoch Flow is currently client-only. Use it inside `"use client"` boundaries in Next.js App Router.

---

### What about React Hook Form?

Epoch Flow provides its own lightweight controlled-state form handling (`values` / `setValues`). You can use it **alongside** React Hook Form if you prefer — for example, using RHF inside individual steps for advanced field-level validation — but **React Hook Form is not required**.

---

## Step 1: Define Your Schema

Epoch Flow uses **Zod** to define the shape of your form and validate each step.

```typescript
import { z } from 'zod'

export const OnboardingSchema = z.object({
  workspaceName: z.string().min(1, 'Workspace name is required'),
  urlSlug: z
    .string()
    .min(1, 'URL slug is required')
    .regex(/^[a-z0-9-]+$/, 'Only lowercase letters, numbers, and hyphens'),
  teamSize: z.enum(['1-5', '6-20', '21-50', '51-100', '100+'], {
    required_error: 'Please select a team size',
  }),
  useCase: z.string().min(1, 'Please select a use case'),
})

export type OnboardingData = z.infer<typeof OnboardingSchema>
```

**Key points:**
- The schema must represent the **entire** form, not just one step.
- Error messages defined here are what users see when validation fails.

---

## Step 2: Create the Flow

Use `createFormFlow` to wire your schema, steps, persistence, and optional mutation together.

```typescript
import { createFormFlow, localStorageDraft } from '@epochflow/core'
import { OnboardingSchema } from './schema'

export const onboardingFlow = createFormFlow({
  schema: OnboardingSchema,
  steps: {
    workspace: ['workspaceName', 'urlSlug'],
    team: ['teamSize', 'useCase'],
    review: [],
  },
  drafts: {
    storage: localStorageDraft({ key: 'onboarding-draft' }),
    restore: 'prompt',
  },
  mutation: async (data) => {
    // Your submit logic — tRPC, REST, GraphQL, etc.
    const response = await fetch('/api/onboarding', {
      method: 'POST',
      body: JSON.stringify(data),
    })
    return response.json()
  },
})

/** The flow's type, for typed hooks: useFormFlow<OnboardingFlow>(). */
export type OnboardingFlow = typeof onboardingFlow
```

**What each option does:**

| Option | Required | Description |
|--------|----------|-------------|
| `schema` | ✅ | Schema for the full form (Zod, Valibot, ArkType, ...) |
| `steps` | ✅ | Maps step names → array of field keys |
| `drafts` | ❌ | Saves values and the current step as a draft |
| `mutation` | ❌ | Async function called on `submit()` |

---

## Step 3: Provide the Flow to Your App

Wrap your component tree (or just the wizard) in `FormFlowProvider`.

```tsx
import { FormFlowProvider } from '@epochflow/react'
import { onboardingFlow } from './flow'

function App() {
  return (
    <FormFlowProvider flow={onboardingFlow}>
      <OnboardingWizard />
    </FormFlowProvider>
  )
}
```

---

## Step 4: Build Step Components

Use `useFormFlow` inside each step to read state, set values, and navigate.

```tsx
import { useFormFlow } from '@epochflow/react'
import type { OnboardingFlow } from './flow'

export function WorkspaceStep() {
  const { values, errors, setValues, next } = useFormFlow<OnboardingFlow>()

  async function handleNext() {
    // Validates this step first; stays put and fills `errors` if it fails.
    await next()
  }

  return (
    <div>
      <label>
        Workspace name
        <input
          value={values.workspaceName ?? ''}
          onChange={(e) => setValues({ workspaceName: e.target.value })}
        />
      </label>
      {errors.workspaceName && (
        <p className="error">{errors.workspaceName[0]}</p>
      )}

      <label>
        URL slug
        <input
          value={values.urlSlug ?? ''}
          onChange={(e) => setValues({ urlSlug: e.target.value })}
        />
      </label>
      {errors.urlSlug && <p className="error">{errors.urlSlug[0]}</p>}

      <button onClick={handleNext}>Next</button>
    </div>
  )
}
```

**Important patterns:**

1. **`next()` validates for you** — it runs your schema, reports errors only for the current step's fields, and only moves on when they pass. It's async, so `await` it if you need the result.
2. **Pass partial objects to `setValues`** — it merges with existing state rather than replacing.
3. **Type `useFormFlow<OnboardingFlow>()`** with the flow's type (`typeof onboardingFlow`) — this gives you typed `values`, errors, step names and submit data.

---

## Step 5: Wire Up a Router

Render the correct step based on `currentStep`.

```tsx
import { useFormFlow } from '@epochflow/react'
import { WorkspaceStep } from './WorkspaceStep'
import { TeamStep } from './TeamStep'
import { ReviewStep } from './ReviewStep'

export function OnboardingWizard() {
  const { currentStep, data } = useFormFlow()

  // Show success screen after submission
  if (data !== null) {
    return <SuccessScreen />
  }

  const steps: Record<string, JSX.Element> = {
    workspace: <WorkspaceStep />,
    team: <TeamStep />,
    review: <ReviewStep />,
  }

  return (
    <div>
      <ProgressIndicator />
      {steps[currentStep] ?? <WorkspaceStep />}
    </div>
  )
}
```

---

## Step 6: Add a Draft Banner (Optional)

With `restore: 'prompt'`, a saved draft waits until the user decides. Use `usePersistedDraft` to show a "restore draft" banner while `hasPendingDraft` is true. (With the default `restore: 'auto'`, the draft is restored straight away and you don't need a banner.)

```tsx
import { usePersistedDraft } from '@epochflow/react'

export function DraftBanner() {
  const { hasPendingDraft, restoreDraft, discardDraft } = usePersistedDraft()

  if (!hasPendingDraft) return null

  return (
    <div className="draft-banner">
      <p>You have a saved draft. Would you like to restore it?</p>
      <button onClick={restoreDraft}>Restore</button>
      <button onClick={() => void discardDraft()}>Start fresh</button>
    </div>
  )
}
```

---

## Step 7: Submit the Form

On your final step, call `submit()` after validating.

```tsx
import { useFormFlow } from '@epochflow/react'

export function ReviewStep() {
  const { values, isSubmitting, submitError, submit, back } = useFormFlow()

  async function handleSubmit() {
    const result = await submit()
    if (result !== null) {
      // Success! The form will re-render with `data !== null`
    }
  }

  return (
    <div>
      <h2>Review</h2>
      <pre>{JSON.stringify(values, null, 2)}</pre>

      {submitError && (
        <p className="error">{submitError.message}</p>
      )}

      <button onClick={back} disabled={isSubmitting}>
        Back
      </button>
      <button onClick={handleSubmit} disabled={isSubmitting}>
        {isSubmitting ? 'Submitting...' : 'Submit'}
      </button>
    </div>
  )
}
```

---

## Next Steps

- **Add more steps** — just add keys to the `steps` config and new components.
- **Skip steps conditionally** — give a step a `when` condition (see `StepDefinition` in the API reference).
- **Style the step indicator** — see `useStepFields()` in the API reference.
- **Read the architecture guide** — understand how the vanilla store and state machine work.

---

## Common Pitfalls

| Problem | Cause | Fix |
|---------|-------|-----|
| "Values reset on refresh" | No `drafts` configured | Add `drafts: { storage: localStorageDraft({ key: '...' }) }` to `createFormFlow` |
| "Type errors on `values`" | Missing or wrong generic on `useFormFlow` | Use `useFormFlow<typeof yourFlow>()`, not the values type |
| "Submit button does nothing" | No `mutation` configured | Pass a `mutation` function to `createFormFlow` |
