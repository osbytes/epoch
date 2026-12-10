# API Reference

> Complete documentation of every public export from `@epochflow/core` and `@epochflow/react`.

---

## Table of Contents

- [@epochflow/core](#epochflow-core)
  - [`createFormFlow`](#createformflow)
  - [`FlowConfig`](#flowconfig)
  - [`StepDefinition`](#stepdefinition)
  - [`FlowState`](#flowstate)
  - [`FlowStatus`](#flowstatus)
  - [`FormFlow`](#formflow)
  - [`createStore`](#createstore)
  - [`createPersistEngine`](#createpersistengine)
  - [`PersistConfig`](#persistconfig)
  - [`PersistEngine`](#persistengine)
  - [`standardSchemaAdapter`](#standardschemaadapter)
  - [`ValidationAdapter`](#validationadapter)
  - [Navigation helpers](#navigation-helpers)
- [@epochflow/react](#epochflow-react)
  - [`FormFlowProvider`](#formflowprovider)
  - [`useFormFlow`](#useformflow)
  - [`useFormFlowContext`](#useformflowcontext)
  - [`useStepFields`](#usestepfields)
  - [`usePersistedDraft`](#usepersisteddraft)

---

## `@epochflow/core` {#epochflow-core}

### `createFormFlow`

```typescript
function createFormFlow<TValues, TOutput, const TSteps, TResult>(
  config: FlowConfig<TValues, TOutput, TSteps, TResult>
): FormFlow<TValues, TOutput, keyof TSteps & string, TResult>
```

Creates a typed, multi-step form flow. Don't pass type arguments: they are inferred.

- `TValues` and `TOutput` come from the schema's input and output types, so transforms work (values hold what the user types, `submit` sends the parsed output).
- Step names become a literal union, so `goTo('reveiw')` is a type error, and each step's field list is checked against the schema.
- `TResult` comes from what `mutation` resolves with, and types `data` and `submit()`.

Creating a flow never touches storage, so it is safe at module scope in server-rendered apps. Saved drafts load when you call `flow.hydrate()`; `FormFlowProvider` does this for you in an effect.

Throws if `steps` is empty.

**Example:**

```typescript
const flow = createFormFlow({
  schema: MySchema,
  steps: {
    personal: ['firstName', 'lastName', 'email'],
    address: ['street', 'city', 'state'],
    review: [],
  },
  persist: { key: 'my-draft', debounceMs: 1000 },
  mutation: (input) => api.createLead(input),
})
```

---

### `FlowConfig`

```typescript
interface FlowConfig<TValues, TOutput, TSteps, TResult> {
  schema: StandardSchemaV1<TValues, TOutput>
  steps: TSteps // Record<string, StepConfig<TValues>>
  validateOnNext?: boolean
  persist?: { key: string; debounceMs?: number }
  mutation?: (input: TOutput) => Promise<TResult>
}
```

| Property | Required | Description |
|----------|----------|-------------|
| `schema` | ✅ | Any [Standard Schema](https://standardschema.dev): Zod 3.24+ or 4, Valibot, ArkType, ... |
| `steps` | ✅ | Step names mapped to their fields or a [`StepDefinition`](#stepdefinition), in display order |
| `validateOnNext` | ❌ | Validate before `next()` moves on and before `goTo()` jumps forward. Default `true` |
| `persist` | ❌ | Saves drafts to `localStorage` |
| `mutation` | ❌ | Called with the parsed output when `submit()` passes validation |

---

### `StepDefinition`

```typescript
type StepConfig<TValues> = readonly (keyof TValues & string)[] | StepDefinition<TValues>

interface StepDefinition<TValues> {
  fields: readonly (keyof TValues & string)[]
  when?: (values: Partial<TValues>) => boolean
  validate?: (values: Partial<TValues>) =>
    | FieldErrors<TValues> | null | undefined
    | Promise<FieldErrors<TValues> | null | undefined>
}
```

A step is either its list of fields or a full definition:

- **`when`** makes the step conditional. Inactive steps are skipped by `next()` and `back()`, `goTo()` refuses them, and fields that only belong to inactive steps are left out of what `submit()` sends. Make those fields optional in your schema.
- **`validate`** runs after the step's schema fields pass, so it never sees invalid input. Use it for async or server checks ("is this URL taken?"). It runs on `next()`, on `goTo()` jumps and on `validateCurrentStep()`, not on `submit()`, so keep the final check on the server.

```typescript
steps: {
  team: ['teamSize'],
  invite: { fields: ['emails'], when: (values) => values.teamSize !== '1-5' },
  workspace: {
    fields: ['slug'],
    validate: async ({ slug }) =>
      (await api.isSlugTaken(slug)) ? { slug: ['That URL is taken'] } : null,
  },
}
```

---

### `FlowState`

```typescript
interface FlowState<TValues, TStep extends string, TResult> {
  values: Partial<TValues>
  errors: FieldErrors<TValues>
  currentStep: TStep
  visitedSteps: TStep[]
  activeSteps: TStep[] // steps whose `when` passes, in order
  status: FlowStatus
  isDirty: boolean
  isValidating: boolean // status === 'validating'
  isSubmitting: boolean // status === 'submitting'
  submitError: Error | null
  data: TResult | null
}
```

The reactive state held by the store. React hooks return this state.

`FieldErrors<TValues>` maps field names, or dotted paths for nested fields such as `teammateEmails.0`, to error messages. Errors that belong to the whole form (for example a `.refine` with no path) are stored under `FORM_ERROR_KEY` (`'_form'`).

---

### `FlowStatus`

```typescript
type FlowStatus = 'idle' | 'hydrating' | 'validating' | 'submitting' | 'success' | 'error'
```

What the flow is doing right now. After a submit it stays `success` or `error` until the next action.

---

### `FormFlow`

```typescript
interface FormFlow<TValues, TOutput, TStep extends string, TResult> {
  store: Store<FlowState<TValues, TStep, TResult>>
  validator: ValidationAdapter<TValues, TOutput>
  persistEngine: PersistEngine | null
  stepNames: readonly TStep[]
  getStepFields: (stepName: TStep) => readonly (keyof TValues & string)[]
  hydrate: () => void
  next: () => Promise<NavigationResult<TValues, TStep>>
  back: () => TStep | null
  goTo: (stepName: TStep, options?: { allowSkip?: boolean }) => Promise<NavigationResult<TValues, TStep>>
  canNext: () => boolean
  canBack: () => boolean
  canSubmit: () => boolean
  isStepActive: (stepName: TStep) => boolean
  validateCurrentStep: () => Promise<FieldErrors<TValues> | null>
  validateAll: () => Promise<FieldErrors<TValues> | null>
  setValues: (values: Partial<TValues>) => void
  setValue: <TField extends keyof TValues & string>(field: TField, value: TValues[TField]) => void
  submit: () => Promise<TResult | null>
  reset: () => void
}
```

The instance returned by `createFormFlow`. You usually reach these through React hooks.

**Navigation:**

| Method | Returns | Description |
|--------|---------|-------------|
| `next()` | `Promise<NavigationResult>` | Validates the current step, then moves to the next active step |
| `back()` | `TStep \| null` | Goes to the previous active step; `null` at the start. Never validates |
| `goTo(name, options?)` | `Promise<NavigationResult>` | Jumps to a step. Going back or to a visited step always works; jumping forward first validates every active step before the target, unless `allowSkip: true` |
| `canNext()` / `canBack()` / `canSubmit()` | `boolean` | Whether there is an active step after or before the current one, or this is the last active step |
| `isStepActive(name)` | `boolean` | Whether a step's `when` passes for the current values |
| `getStepFields(name)` | `readonly string[]` | The fields that belong to a step |

`NavigationResult` tells you what happened:

```typescript
type NavigationResult<TValues, TStep> =
  | { ok: true; step: TStep }
  | { ok: false; reason: 'invalid'; errors: FieldErrors<TValues> } // errors are also in state
  | { ok: false; reason: 'end' | 'inactive' | 'unknown' }
```

With `validateOnNext: false`, `next()` and `goTo()` never validate.

**Values, validation and submit:**

| Method | Returns | Description |
|--------|---------|-------------|
| `setValues(partial)` | `void` | Merges values into the form state and marks it dirty |
| `setValue(field, value)` | `void` | Sets one field, typed by field |
| `validateCurrentStep()` | `Promise<FieldErrors \| null>` | Validates the current step's fields, then its `validate`, and stores the errors |
| `validateAll()` | `Promise<FieldErrors \| null>` | Validates the whole form (minus inactive-step fields) and stores the errors |
| `submit()` | `Promise<TResult \| null>` | Validates everything, then calls `mutation` with the parsed output; `null` if invalid or if the mutation threw (see `submitError`). Fields that only belong to inactive steps are left out |
| `hydrate()` | `void` | Loads the saved draft, keeping only fields the flow knows; runs once |
| `reset()` | `void` | Clears values, errors, progress and the saved draft |

Validation is async because Standard Schema validators may be async.

---

### `createStore`

```typescript
function createStore<TState extends object>(initialState: TState): Store<TState>

interface Store<TState> {
  getState: () => TState
  setState: (partial: Partial<TState>) => void
  subscribe: (listener: () => void) => () => void
}
```

A minimal reactive store. Used internally by `createFormFlow`; exposed for advanced use cases.

---

### `createPersistEngine`

```typescript
function createPersistEngine(config: PersistConfig): PersistEngine
```

Creates a `localStorage`-backed persistence engine. Every method does nothing when `localStorage` is unavailable (server rendering, workers, blocked storage). `getBrowserStorage()` returns `localStorage` or `null` under the same rules.

---

### `PersistConfig`

```typescript
interface PersistConfig {
  key: string
  debounceMs?: number
}
```

| Property | Default | Description |
|----------|---------|-------------|
| `key` | — | `localStorage` key |
| `debounceMs` | `1000` | Milliseconds to wait before persisting |

---

### `PersistEngine`

```typescript
interface PersistEngine {
  save: (data: unknown) => void
  load: () => unknown | null
  clear: () => void
  connectToStore: <TValues>(store: {
    getState: () => { values: Partial<TValues> }
    subscribe: (listener: () => void) => () => void
  }) => () => void
}
```

Saves, loads and clears draft values. `connectToStore` saves whenever the store's `values` change (not on error or status updates).

---

### `standardSchemaAdapter`

```typescript
function standardSchemaAdapter<TValues, TOutput>(
  schema: StandardSchemaV1<TValues, TOutput>
): ValidationAdapter<TValues, TOutput>
```

Validates against any Standard Schema. Used internally by `createFormFlow`.

---

### `ValidationAdapter`

```typescript
interface ValidationAdapter<TValues, TOutput> {
  validateFields: (fields: readonly string[], values: Partial<TValues>) => Promise<FieldErrors<TValues> | null>
  validateAll: (values: Partial<TValues>) => Promise<
    { success: true; data: TOutput } | { success: false; errors: FieldErrors<TValues> }
  >
}
```

| Method | Description |
|--------|-------------|
| `validateFields(fields, values)` | Runs the whole schema and keeps only errors whose first path segment is one of `fields`, so it works with any validator |
| `validateAll(values)` | Validates the full schema and returns the parsed output |

`formatIssues(issues)` turns Standard Schema issues into `FieldErrors`.

---

### Navigation helpers

```typescript
function getNextStep<TStep extends string>(steps: readonly TStep[], currentStep: TStep, isActive?: (step: TStep) => boolean): TStep | null
function getPreviousStep<TStep extends string>(steps: readonly TStep[], currentStep: TStep, isActive?: (step: TStep) => boolean): TStep | null
function isLastStep<TStep extends string>(steps: readonly TStep[], currentStep: TStep, isActive?: (step: TStep) => boolean): boolean
```

Pure functions over the step list. `isActive` (default: every step) lets them skip inactive steps. The current step lives in the flow's store; these only answer where you can go from it. Exposed for framework adapters.

---

## `@epochflow/react` {#epochflow-react}

### `FormFlowProvider`

```tsx
function FormFlowProvider({
  children,
  flow,
}: {
  children: React.ReactNode
  flow: FormFlow
}): JSX.Element
```

Provides a form flow instance to all descendant components via React context, and calls `flow.hydrate()` in an effect so saved drafts load only in the browser.

**Example:**

```tsx
<FormFlowProvider flow={onboardingFlow}>
  <App />
</FormFlowProvider>
```

---

### `useFormFlow`

```typescript
function useFormFlow<TValues>(): UseFormFlowReturn<TValues>
```

Primary hook for consuming form state and actions. Returns everything in [`FlowState`](#flowstate) plus:

```typescript
interface UseFormFlowReturn<TValues> extends FlowState<TValues> {
  next: () => Promise<NavigationResult<TValues>>
  back: () => string | null
  goTo: (stepName: string, options?: { allowSkip?: boolean }) => Promise<NavigationResult<TValues>>
  canNext: boolean
  canBack: boolean
  canSubmit: boolean
  setValues: (values: Partial<TValues>) => void
  setValue: <TField extends keyof TValues & string>(field: TField, value: TValues[TField]) => void
  validateCurrentStep: () => Promise<FieldErrors<TValues> | null>
  validateAll: () => Promise<FieldErrors<TValues> | null>
  submit: () => Promise<unknown>
  reset: () => void
}
```

Pass your form values type as a generic for typed values and setters:

```typescript
const { values, setValues } = useFormFlow<OnboardingData>()
// values.workspaceName is string | undefined
```

---

### `useFormFlowContext`

```typescript
function useFormFlowContext<TValues>(): FormFlow<TValues>
```

Returns the raw `FormFlow` instance from context. Useful for building custom hooks or framework adapters.

**Throws** if called outside of a `FormFlowProvider`.

---

### `useStepFields`

```typescript
function useStepFields(stepName: string): UseStepFieldsReturn
```

Returns metadata about a specific step.

```typescript
interface UseStepFieldsReturn {
  fields: string[]
  isCurrent: boolean
  isVisited: boolean
  isActive: boolean // the step's `when` passes
}
```

**Use case:** Building a step indicator / progress bar.

```tsx
function StepIndicator() {
  const steps = ['personal', 'address', 'review']

  return (
    <div>
      {steps.map((step) => {
        const { isCurrent, isVisited } = useStepFields(step)
        return (
          <span
            key={step}
            className={isCurrent ? 'active' : isVisited ? 'completed' : 'pending'}
          >
            {step}
          </span>
        )
      })}
    </div>
  )
}
```

---

### `usePersistedDraft`

```typescript
function usePersistedDraft(): UsePersistedDraftReturn
```

Opt-in hook for building draft save / restore UI.

```typescript
interface UsePersistedDraftReturn {
  hasDraft: boolean
  shouldShowRestorePrompt: boolean
  saveDraft: () => void
  restoreDraft: () => void
  clearDraft: () => void
}
```

Only works when `persist` is configured in `createFormFlow`. The store auto-persists on every value change; this hook exposes manual controls, the `hasDraft` flag, and `shouldShowRestorePrompt` (whether to show a restore affordance for the current provider mount—`false` after a successful `restoreDraft`, even when `hasDraft` stays `true`).

**Example:**

```tsx
function DraftBanner() {
  const { shouldShowRestorePrompt, restoreDraft, clearDraft } = usePersistedDraft()

  if (!shouldShowRestorePrompt) return null

  return (
    <div>
      <p>Draft found</p>
      <button onClick={restoreDraft}>Restore</button>
      <button onClick={clearDraft}>Dismiss</button>
    </div>
  )
}
```

---

## Type Inference Chain

Epoch Flow's types flow from your schema through every layer:

```
Schema (Zod, Valibot, ArkType, ...)
    ↓
createFormFlow({ schema, steps, mutation })   →  values, step names and submit result inferred
    ↓
FormFlowProvider flow={flow}
    ↓
useFormFlow<YourValues>()  →  typed values, errors and setters
```

On the flow object itself everything is inferred. In React, pass your values type to `useFormFlow` (without it, values are `Record<string, unknown>`).
