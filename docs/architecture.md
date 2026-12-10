# Architecture

> How Epoch Flow works under the hood.

---

## Design Principles

1. **Headless** — No UI opinions. Epoch Flow is data + logic only.
2. **Framework-agnostic core** — The store, navigation, validation and drafts are plain TypeScript.
3. **Composable** — Works with React Hook Form, Zod, and tRPC without replacing them.
4. **Type-safe end-to-end** — Your Zod schema type flows through every layer.

---

## System Overview

```
┌─────────────────────────────────────────┐
│           React Components              │
│  ┌─────────────┐    ┌────────────────┐  │
│  │useFormFlow  │    │usePersistedDraft│  │
│  └──────┬──────┘    └────────────────┘  │
│         │                                │
│  ┌──────▼──────┐                        │
│  │FormFlowProvider                      │
│  └──────┬──────┘                        │
└─────────┼───────────────────────────────┘
          │ React Context
┌─────────▼───────────────────────────────┐
│         @epochflow/core                     │
│  ┌──────────────┐  ┌─────────────────┐  │
│  │ createStore  │  │ navigation helpers│ │
│  │ (observable) │  │ (pure functions) │  │
│  └───────┬──────┘  └────────┬────────┘  │
│          │                  │            │
│  ┌───────▼──────────────────▼────────┐  │
│  │         createFormFlow            │  │
│  │  ┌─────────┐    ┌──────────────┐ │  │
│  │  │ validator│    │ drafts       │ │  │
│  │  └─────────┘    └──────────────┘ │  │
│  └───────────────────────────────────┘  │
└─────────────────────────────────────────┘
```

---

## The Store (`createStore`)

A minimal reactive store with no external dependencies.

```typescript
function createStore<T>(initialState: FlowState<T>) {
  let state = { ...initialState }
  const listeners = new Set<() => void>()

  return {
    getState: () => state,
    setState: (partial) => {
      state = { ...state, ...partial }
      listeners.forEach((fn) => fn())
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
```

**Why not Zustand / Redux / Valtio?**

- Zero dependencies keeps the core lightweight.
- The surface area is tiny (get, set, subscribe).
- React integration happens via `useSyncExternalStore`, not a framework-specific binding.

---

## Navigation (`getNextStep`, `getPreviousStep`, `isLastStep`)

The current step lives in one place: `store.currentStep`. Navigation is a set of pure functions over the ordered step list that answer "where can we go from here":

```typescript
getNextStep(stepNames, 'workspace')     // 'team'
getPreviousStep(stepNames, 'workspace') // null
isLastStep(stepNames, 'review')         // true
```

**Why not a stateful machine?** An earlier version kept its own step index next to the store's `currentStep`, and the two could drift apart. With one source of truth, restoring a draft or resetting the form is just a store update.

---

## Validation (`standardSchemaAdapter`)

The schema can be anything that implements [Standard Schema](https://standardschema.dev) (Zod 3.24+ and 4, Valibot, ArkType, ...). Core copies the spec's types instead of importing a validator, so it has no runtime dependencies.

### Per-Step Validation

When `validateCurrentStep()` is called:

1. Look up the fields for `currentStep` from `config.steps`.
2. Run the **whole** schema against the current values (awaiting it, since validators may be async).
3. Keep only the issues whose first path segment is one of the step's fields.
4. Store and return those errors, or `null`.

**Why the whole schema instead of `.pick()`?** Picking only works for object schemas from one library. Filtering issues works with every Standard Schema validator. The trade-off: object-level refinements (`.refine` on the whole object) only run once every field is valid, so they surface at submit time.

### Full Validation

`validateAll()` and `submit()` validate the **entire** schema. This catches cross-field rules (e.g., "if country is US, state is required") that step-level validation can miss. Issues without a path go under `_form`.

---

## Drafts (`createDraftController`)

A draft is a `DraftSnapshot`: the values, the step the user was on, a format `version` and `updatedAt`. Drafts go through a `DraftStorage` with async `load`, `save` and `clear`, so the same engine works with `localStorage`, memory, or a server.

### How It Works

1. **Load** on `flow.hydrate()`, never at creation, so server rendering never touches storage. `FormFlowProvider` calls it in an effect. Status is `hydrating` / `draftStatus: 'loading'` meanwhile.
2. **Upgrade or discard**: a draft from another `version` goes through `migrate`, or is deleted.
3. **Restore**: known fields only, and the saved step if it still exists and is active. In `prompt` mode the snapshot waits in `pendingDraft` instead.
4. **Save**: a store subscription schedules a debounced save when the values or the current step change (compared by reference, so error and status updates don't trigger writes). Saves are queued so the last change wins.
5. **Clear** on successful submit and on `reset()`.

**Why does saving wait for the load?** Otherwise the empty form on a new device would overwrite the draft saved on another one before it loaded. For the same reason, a failed load leaves saving off until `hydrate()` succeeds.

**Why debounce?** It avoids a write (or a request) per keystroke. The default is 1s; `flushDraft()` saves immediately when you need it.

**Serialization:** drafts are plain JSON. Dates become ISO strings, so keep that in mind if your schema uses dates.

---

## React Integration

### `useSyncExternalStore`

React hooks subscribe to the vanilla store via `useSyncExternalStore` (React 18+):

```typescript
const state = useSyncExternalStore(
  flow.store.subscribe,
  flow.store.getState,
  flow.store.getState
)
```

This is the official React pattern for external stores. It:
- Supports concurrent features (Suspense, transitions).
- Prevents tearing during rapid updates.
- Works in SSR (server snapshot = client snapshot in our case).

### Selectors

Hooks subscribe through a small `useStoreSelector`: it caches the last selection per state and selector, and keeps the previous reference when the new slice is shallowly equal, so `useSyncExternalStore` sees a stable snapshot and skips the re-render. `useFormFlow(flow, selector)`, `useStepFields` and `usePersistedDraft` use it, so a step indicator doesn't re-render on every keystroke. The full `useFormFlow()` subscribes to the whole state.

### Typing from the flow

The hooks take the flow's type (`typeof flow`) and read the values, step and result types out of it with `infer`. The type argument is constrained to an `AnyFormFlow` shape with only covariant members, so any flow fits and a plain values type is rejected.

### Why Not Context + `useReducer`?

- Context re-renders all consumers on every change. With `useSyncExternalStore`, only components calling the hook re-render.
- The store is framework-agnostic — future Vue/Svelte adapters can reuse the same core.

### Draft UI (`usePersistedDraft`)

`usePersistedDraft` exposes the draft fields from state (`draftStatus`, `pendingDraft`, `lastSavedAt`, `draftError`) plus `restoreDraft`, `discardDraft` and `flushDraft`. With `restore: 'prompt'`, show a banner while `hasPendingDraft` is true; restoring or discarding clears it.

---

## Package Boundaries

```
epoch/
├── packages/
│   ├── core/          # Zero React dependencies
│   │   ├── store/
│   │   ├── navigation/
│   │   ├── validation/
│   │   └── types.ts
│   ├── react/         # Only React dependency
│   │   ├── FormFlowProvider.tsx
│   │   ├── useFormFlow.ts
│   │   ├── useStepFields.ts
│   │   └── usePersistedDraft.ts
│   └── trpc/          # Only tRPC dependency (types only at runtime)
│       ├── createDraftRouter.ts
│       ├── trpcDraftStorage.ts
│       └── memoryDraftStore.ts
```

**Rule:** `core` never imports from `react` or `trpc`. `react` and `trpc` only import `core` exports. No circular dependencies.

---

## tRPC (`submitTo`, `@epochflow/trpc`)

**Submitting.** `submitTo` accepts anything with `mutate(input)` or `mutateAsync(input)`, so core needs no tRPC import and the types still flow: the schema's output must fit the procedure's input, and `data` takes the procedure's output type. A tRPC client procedure is a proxy that returns a function for any property, so core picks `mutateAsync` only when the target owns it (a React Query result) and calls `mutate` otherwise.

**Server drafts.** `createDraftRouter` builds `load`, `save` and `clear` on the procedure you pass, so your auth middleware runs first and the store receives its context. It is generic over the procedure's context, so the store's `ctx` is typed. Inputs are checked by plain parser functions (no validator dependency), drafts may be partial or invalid, and a size limit applies. `save` keeps the draft with the newest `updatedAt`, so a slow request from one device can't overwrite a newer save from another. The package has no runtime tRPC import; `@trpc/server` is a peer dependency for types.

**Client.** `trpcDraftStorage(trpc.drafts, { flowId })` adapts the procedures to the async `DraftStorage` interface, so the draft engine is the same for `localStorage` and the server.

---

## Data Flow

### User Types → Value Update

```
User types in input
    ↓
onChange calls setValues({ field: value })
    ↓
Store merges partial → new state
    ↓
Subscribers notified (useSyncExternalStore)
    ↓
React re-renders component with new values
    ↓
Draft controller debounce-saves values and step to the draft storage
```

### User Clicks Next

```
Button onClick awaits validateCurrentStep()
    ↓
Whole schema validates; issues filtered to the current step's fields
    ↓
If errors: store.errors updated, component shows errors
    ↓
If valid: next() → getNextStep() picks the new step name
    ↓
Store.currentStep updated
    ↓
Component re-renders with new step
```

### User Clicks Submit

```
Button onClick calls submit()
    ↓
Full schema validates (status: 'validating')
    ↓
If errors: store.errors updated, return null
    ↓
If valid: status = 'submitting'
    ↓
mutation(parsedOutput) called with the schema's typed output
    ↓
On success: status = 'success', store.data = result, clear the draft, return result
    ↓
On error: status = 'error', store.submitError = error, return null
```

---

## Future Architecture Directions

- **URL sync** — Sync `currentStep` to `?step=workspace` for back-button support.
- **Server-side rendering** — Load the server draft during SSR and pass it to the flow, so the first paint already shows it.
- **Vue / Svelte adapters** — Reuse `core` with framework-specific bindings.

---

## File Size Budget

| Package | Approximate Size (gzipped) |
|---------|---------------------------|
| `@epochflow/core` | ~3.8 KB |
| `@epochflow/react` | ~1.3 KB |
| `@epochflow/trpc` | ~1.1 KB |
| **Core + React** | **~5 KB** |

Measured with `gzip` on each package's `dist/index.js`. None of the packages has runtime dependencies besides `@epochflow/core`; React, its JSX runtime and tRPC are peer dependencies and are never bundled.
