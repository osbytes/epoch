# Architecture

> How Epoch Flow works under the hood.

---

## Design Principles

1. **Headless** — No UI opinions. Epoch Flow is data + logic only.
2. **Framework-agnostic core** — The state machine, store, and validation run in vanilla JS.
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
│  │  │ validator│    │persistEngine │ │  │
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

## Persistence (`createPersistEngine`)

### How It Works

1. **Load** on `flow.hydrate()`, never at creation, so server rendering never touches storage. `FormFlowProvider` calls it in an effect. Saved fields the flow doesn't know are dropped.
2. **Auto-save** via store subscription — a debounced write whenever `values` change (error and status updates don't trigger a write).
3. **Clear** on successful submit and on `reset()` — removes the draft so users don't see stale data on return.

Every storage call does nothing when `localStorage` is unavailable (server, workers, blocked storage).

```typescript
const engine = createPersistEngine({ key: 'draft', debounceMs: 1000 })

// Auto-wire to store
engine.connectToStore(store)
```

**Why debounce?**

- Prevents excessive `localStorage` writes on every keystroke.
- Default 1s is a good balance between durability and performance.

**Serialization:**

- Uses `JSON.stringify` / `JSON.parse`.
- Dates are serialized as ISO strings — document this caveat if your schema uses `z.date()`.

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

### Why Not Context + `useReducer`?

- Context re-renders all consumers on every change. With `useSyncExternalStore`, only components calling the hook re-render.
- The store is framework-agnostic — future Vue/Svelte adapters can reuse the same core.

### Draft restore UI (`usePersistedDraft`)

`usePersistedDraft` reports `hasDraft` when storage holds a snapshot, and `shouldShowRestorePrompt` for whether to show a restore affordance on the current `FormFlowProvider` mount. Calling `restoreDraft()` keeps `hasDraft` true (the snapshot remains) but clears the prompt until the draft is cleared and saved again or the provider remounts—so apps do not need parallel visibility state for the common “restore once per visit” pattern.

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
│   └── react/         # Only React dependency
│       ├── FormFlowProvider.tsx
│       ├── useFormFlow.ts
│       ├── useStepFields.ts
│       └── usePersistedDraft.ts
```

**Rule:** `core` never imports from `react`. `react` only imports types and `core` exports. No circular dependencies.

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
Persist engine debounce-saves to localStorage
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
- **Branching steps** — DAG instead of linear array for conditional flows.
- **Server-side rendering** — Hydrate drafts from cookies instead of localStorage.
- **Vue / Svelte adapters** — Reuse `core` with framework-specific bindings.

---

## File Size Budget

| Package | Approximate Size (gzipped) |
|---------|---------------------------|
| `@epochflow/core` | ~1.7 KB |
| `@epochflow/react` | ~7 KB |
| **Total** | **~9 KB** |

These are rough estimates from the build output. The core stays small because it has zero runtime dependencies.
