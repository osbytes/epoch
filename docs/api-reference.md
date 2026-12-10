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
  - [`DraftsConfig`](#draftsconfig)
  - [`DraftStorage`](#draftstorage)
  - [`localStorageDraft`](#localstoragedraft)
  - [`memoryDraft`](#memorydraft)
  - [`standardSchemaAdapter`](#standardschemaadapter)
  - [`ValidationAdapter`](#validationadapter)
  - [Navigation helpers](#navigation-helpers)
- [@epochflow/react](#epochflow-react)
  - [`FormFlowProvider`](#formflowprovider)
  - [`useFormFlow`](#useformflow)
  - [`useFormFlowContext`](#useformflowcontext)
  - [`useStepFields`](#usestepfields)
  - [`usePersistedDraft`](#usepersisteddraft)
- [@epochflow/trpc](#epochflow-trpc)
  - [`createDraftRouter`](#createdraftrouter)
  - [`DraftStore`](#draftstore)
  - [`trpcDraftStorage`](#trpcdraftstorage)
  - [`memoryDraftStore`](#memorydraftstore)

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
  drafts: { storage: localStorageDraft({ key: 'my-draft' }) },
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
  drafts?: DraftsConfig
  submitTo?: SubmitTarget<TOutput, TResult> // { mutate } or { mutateAsync }
  mutation?: (input: TOutput) => Promise<TResult>
}
```

| Property | Required | Description |
|----------|----------|-------------|
| `schema` | ✅ | Any [Standard Schema](https://standardschema.dev): Zod 3.24+ or 4, Valibot, ArkType, ... |
| `steps` | ✅ | Step names mapped to their fields or a [`StepDefinition`](#stepdefinition), in display order |
| `validateOnNext` | ❌ | Validate before `next()` moves on and before `goTo()` jumps forward. Default `true` |
| `drafts` | ❌ | Saves progress (values and step) as a draft; see [`DraftsConfig`](#draftsconfig) |
| `submitTo` | ❌ | A tRPC mutation (`trpc.workspace.create`) or React Query `useMutation()` result. Its input must accept the schema output; `data` gets its result type |
| `mutation` | ❌ | Async function called with the parsed output when `submit()` passes validation |

Set `submitTo` or `mutation`, not both (`createFormFlow` throws). `submitTo` is matched by shape, so core doesn't depend on tRPC: an object with `mutate(input)` or `mutateAsync(input)` returning a promise works. When the target owns `mutateAsync` (a React Query result), that is called; otherwise `mutate`.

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
  draftStatus: DraftStatus // 'idle' | 'loading' | 'ready' | 'saving' | 'error'
  pendingDraft: DraftSnapshot | null // waiting for restoreDraft() in prompt mode
  lastSavedAt: number | null
  draftError: Error | null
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
  stepNames: readonly TStep[]
  getStepFields: (stepName: TStep) => readonly (keyof TValues & string)[]
  hydrate: () => Promise<void>
  restoreDraft: () => void
  discardDraft: () => Promise<void>
  flushDraft: () => Promise<void>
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
| `hydrate()` | `Promise<void>` | Loads the saved draft (see [`DraftsConfig`](#draftsconfig)); repeat calls return the same load, or retry after a failure |
| `restoreDraft()` | `void` | Applies `pendingDraft` (prompt mode) |
| `discardDraft()` | `Promise<void>` | Drops `pendingDraft` and deletes the saved draft |
| `flushDraft()` | `Promise<void>` | Saves now instead of waiting for the debounce, e.g. before navigating away |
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

### `DraftsConfig`

```typescript
interface DraftsConfig {
  storage: DraftStorage
  version?: number // default 1
  migrate?: (values: Record<string, unknown>, fromVersion: number) => Record<string, unknown> | null
  restore?: 'auto' | 'prompt' // default 'auto'
  debounceMs?: number // default 1000
}
```

Pass it as `drafts` to `createFormFlow`. A draft holds the values **and the step the user was on**, so they resume where they left off.

| Property | Description |
|----------|-------------|
| `storage` | Where the draft lives: `localStorageDraft({ key })`, `memoryDraft()`, a server via `@epochflow/trpc`, or your own `DraftStorage` |
| `version` | Bump when the form changes shape. Drafts from another version go through `migrate`, or are deleted without it |
| `migrate` | Upgrades old values; return `null` to discard the draft |
| `restore` | `auto` restores as soon as the draft loads. `prompt` keeps it in `pendingDraft` until `restoreDraft()` or `discardDraft()` |
| `debounceMs` | Wait after the last change before saving |

How saving works:

- Nothing loads until `flow.hydrate()` (the React provider calls it), so server rendering never touches storage.
- Saving starts only **after** the draft has loaded, so an empty form never overwrites a saved draft. If loading fails, saving stays off; `draftStatus` is `error` and calling `hydrate()` again retries.
- A save is scheduled when the values or the current step change, not on error or status updates. Saves run in order, so the last change wins.
- Restoring keeps only fields the flow knows, and falls back to the first step if the saved step no longer exists or is inactive.
- The draft is deleted after a successful `submit()` and on `reset()`.

---

### `DraftStorage`

```typescript
interface DraftStorage {
  load: () => Promise<DraftSnapshot | null>
  save: (snapshot: DraftSnapshot) => Promise<void>
  clear: () => Promise<void>
}

interface DraftSnapshot {
  version: number
  step: string
  values: Record<string, unknown> // may be partial or invalid
  updatedAt: number // ms since epoch
}
```

Each storage instance holds one draft, so its key is part of how you create it. Implement this to keep drafts anywhere. `parseDraftSnapshot(raw)` checks untrusted data (from storage or a server) and returns a snapshot or `null`.

---

### `localStorageDraft`

```typescript
function localStorageDraft(options: { key: string }): DraftStorage
```

Keeps the draft in `localStorage`. Every method does nothing (and `load` returns `null`) when `localStorage` is unavailable: server rendering, workers, blocked storage. `getBrowserStorage()` returns `localStorage` or `null` under the same rules.

---

### `memoryDraft`

```typescript
function memoryDraft(initial?: DraftSnapshot | null): DraftStorage & { current: () => DraftSnapshot | null }
```

Keeps the draft in memory. Useful in tests, and to simulate two devices by giving two flows the same instance.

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
// From the nearest provider, typed from the flow:
function useFormFlow<TFlow = FormFlow>(): UseFormFlowReturnOf<TFlow>
// With an explicit flow (no provider needed):
function useFormFlow<TFlow>(flow: TFlow): UseFormFlowReturnOf<TFlow>
// Only a slice of the state:
function useFormFlow<TFlow, TSelected>(
  flow: TFlow,
  selector: (state: FlowStateOf<TFlow>) => TSelected
): TSelected
```

Primary hook for form state and actions. Pass the flow's **type**, not a values type: `useFormFlow<typeof onboardingFlow>()`. Values, step names and the submit result are inferred from it. Without a type argument, values are `Record<string, unknown>` and steps are `string`.

```typescript
const { values, setValues, goTo } = useFormFlow<typeof onboardingFlow>()
// values.workspaceName is string | undefined
goTo('reveiw') // type error: not a step of this flow
```

The full form returns everything in [`FlowState`](#flowstate) plus:

```typescript
interface UseFormFlowReturn<TValues, TStep, TResult> extends FlowState<TValues, TStep, TResult> {
  next: () => Promise<NavigationResult<TValues, TStep>>
  back: () => TStep | null
  goTo: (stepName: TStep, options?: { allowSkip?: boolean }) => Promise<NavigationResult<TValues, TStep>>
  canNext: boolean
  canBack: boolean
  canSubmit: boolean
  setValues: (values: Partial<TValues>) => void
  setValue: <TField extends keyof TValues & string>(field: TField, value: TValues[TField]) => void
  validateCurrentStep: () => Promise<FieldErrors<TValues> | null>
  validateAll: () => Promise<FieldErrors<TValues> | null>
  submit: () => Promise<TResult | null>
  reset: () => void
}
```

The full form re-renders on every state change. **With a selector**, the component re-renders only when the selected slice changes, compared one level deep (`shallowEqual`), so a selector may return a new object or array each time:

```typescript
const firstName = useFormFlow(onboardingFlow, (state) => state.values.workspaceName)
const progress = useFormFlow(onboardingFlow, (state) => ({
  step: state.currentStep,
  visited: state.visitedSteps.length,
}))
```

Type helpers for your own components: `FlowValues<typeof flow>`, `FlowStep<typeof flow>`, `FlowResult<typeof flow>`, `FlowOutput<typeof flow>`, `FlowStateOf<typeof flow>` and `UseFormFlowReturnOf<typeof flow>`.

**Throws** when no flow is passed and there is no `FormFlowProvider`.

---

### `useFormFlowContext`

```typescript
function useFormFlowContext<TFlow = FormFlow>(): FormFlow<FlowValues<TFlow>, FlowOutput<TFlow>, FlowStep<TFlow>, FlowResult<TFlow>>
```

Returns the `FormFlow` instance from context, typed as the flow you name. Useful for building custom hooks or framework adapters.

**Throws** if called outside of a `FormFlowProvider`.

---

### `useStepFields`

```typescript
function useStepFields<TFlow = FormFlow>(stepName: FlowStep<TFlow>): UseStepFieldsReturn
```

Returns metadata about a specific step, and re-renders only when that step's status changes.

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
function StepDot({ step }: { step: FlowStep<typeof onboardingFlow> }) {
  const { isCurrent, isVisited, isActive } = useStepFields<typeof onboardingFlow>(step)
  if (!isActive) return null
  return <span className={isCurrent ? 'active' : isVisited ? 'completed' : 'pending'}>{step}</span>
}
```

---

### `usePersistedDraft`

```typescript
function usePersistedDraft(): UsePersistedDraftReturn
```

Draft status and actions, for "Saved" indicators and "restore your draft?" prompts. Does nothing unless `drafts` is configured.

```typescript
interface UsePersistedDraftReturn {
  draftStatus: DraftStatus
  pendingDraft: DraftSnapshot | null
  hasPendingDraft: boolean
  lastSavedAt: number | null
  draftError: Error | null
  restoreDraft: () => void
  discardDraft: () => Promise<void>
  flushDraft: () => Promise<void>
}
```

**Example** (with `restore: 'prompt'`):

```tsx
function DraftBanner() {
  const { hasPendingDraft, restoreDraft, discardDraft } = usePersistedDraft()

  if (!hasPendingDraft) return null

  return (
    <div>
      <p>Pick up where you left off?</p>
      <button onClick={restoreDraft}>Restore</button>
      <button onClick={() => void discardDraft()}>Start fresh</button>
    </div>
  )
}
```

---

## `@epochflow/trpc` {#epochflow-trpc}

Server-side drafts over tRPC v11. See the [Server Drafts guide](./server-drafts.md).

### `createDraftRouter`

```typescript
function createDraftRouter(options: {
  procedure: BaseProcedure // e.g. protectedProcedure
  store: DraftStore<Context> // Context: what the procedure's resolvers see
  maxBytes?: number // default 100_000
}): {
  load: QueryProcedure<{ input: DraftKey; output: DraftSnapshot | null }>
  save: MutationProcedure<{ input: SaveDraftInput; output: SaveDraftResult }>
  clear: MutationProcedure<{ input: DraftKey; output: void }>
}
```

Builds the draft procedures on your procedure. Mount the result in your router (`drafts: createDraftRouter(...)`). Inputs are checked with plain functions (`parseDraftKey`, `createSaveInputParser`): ids are 1–200 characters, the snapshot must have the right shape and fit in `maxBytes` of JSON. Values are **not** checked against your form schema. A save older than the stored draft (by `updatedAt`) is ignored and returns `{ saved: false, updatedAt }`.

```typescript
interface DraftKey {
  flowId: string
  draftId: string
}
interface SaveDraftInput extends DraftKey {
  snapshot: DraftSnapshot
}
interface SaveDraftResult {
  saved: boolean
  updatedAt: number
}
```

---

### `DraftStore`

```typescript
interface DraftStore<TContext> {
  get: (ctx: TContext, key: DraftKey) => Promise<DraftSnapshot | null>
  set: (ctx: TContext, key: DraftKey, snapshot: DraftSnapshot) => Promise<void>
  delete: (ctx: TContext, key: DraftKey) => Promise<void>
}
```

Where the server keeps drafts. Scope them with the context, for example by `ctx.userId`.

---

### `trpcDraftStorage`

```typescript
function trpcDraftStorage(
  client: DraftProceduresClient, // e.g. trpc.drafts
  options: { flowId: string; draftId?: string } // draftId defaults to 'default'
): DraftStorage
```

A [`DraftStorage`](#draftstorage) that calls the draft procedures. Pass it as `drafts.storage`. A malformed `load` response counts as no draft; request errors reach the flow as `draftStatus: 'error'`.

---

### `memoryDraftStore`

```typescript
function memoryDraftStore<TContext>(options?: {
  scope?: (ctx: TContext) => string
}): DraftStore<TContext> & { size: () => number }
```

Keeps drafts in a `Map`, scoped by `scope(ctx)`. For tests and demos: drafts are lost on restart.

---

## Type Inference Chain

Epoch Flow's types flow from your schema through every layer:

```
Schema (Zod, Valibot, ArkType, ...)
    ↓
createFormFlow({ schema, steps, submitTo })   →  values, step names and submit result inferred
    ↓
FormFlowProvider flow={flow}
    ↓
useFormFlow<typeof flow>()  →  typed values, errors, setters, step names and data
```

On the flow object itself everything is inferred. In React, pass the flow's type to `useFormFlow` (or pass the flow itself: `useFormFlow(flow)`); without it, values are `Record<string, unknown>`.
