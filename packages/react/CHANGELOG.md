# Changelog

## 0.2.0

### Minor Changes

- 0b13d74: Draft engine with pluggable storage (breaking).
  - Replace `persist` with `drafts: { storage, version?, migrate?, restore?, debounceMs? }`. Drafts save the values **and the current step**, and restore both.
  - `DraftStorage` is async (`load`, `save`, `clear`), so drafts can live on a server. Built in: `localStorageDraft({ key })` (safe without `localStorage`) and `memoryDraft()`.
  - Versioned drafts: older versions go through `migrate` or are discarded.
  - `restore: 'prompt'` keeps a loaded draft in `pendingDraft` until `restoreDraft()` or `discardDraft()`.
  - Saving starts only after the draft has loaded, so an empty form never overwrites a saved draft; a failed load keeps saving off until `hydrate()` succeeds.
  - New state: `draftStatus`, `pendingDraft`, `lastSavedAt`, `draftError`. New methods: `restoreDraft()`, `discardDraft()`, `flushDraft()`. `hydrate()` now returns a promise.
  - `usePersistedDraft` now returns the draft state plus `restoreDraft`, `discardDraft` and `flushDraft`. Removed `createPersistEngine`, `PersistEngine`, `flow.persistEngine`, and the hook's `hasDraft`, `shouldShowRestorePrompt`, `saveDraft` and `clearDraft`.

- cda5b92: Guarded navigation and branching steps (breaking).
  - `next()` validates the current step before moving on and returns a `NavigationResult` (`{ ok: true, step }` or `{ ok: false, reason, errors? }`). It is now async.
  - `goTo(step, { allowSkip })` is async. Going back or to a visited step always works; jumping forward validates every active step in between unless `allowSkip` is set. Set `validateOnNext: false` to turn the guards off.
  - Steps can be a `StepDefinition`: `{ fields, when?, validate? }`. `when` makes a step conditional (skipped by navigation, refused by `goTo`, its fields left out of `submit`). `validate` runs async or server checks after the step's fields pass.
  - New `activeSteps` in state, `flow.isStepActive(step)`, and `isActive` from `useStepFields`.
  - Navigation helpers take an optional `isActive` predicate.

- 0fa77e1: Typed core and Standard Schema validation (breaking).
  - `schema` accepts any Standard Schema (Zod 3.24+ and 4, Valibot, ArkType). Zod is no longer a peer dependency.
  - Types are inferred from the schema and steps: step names are a literal union, `setValues` takes `Partial<Values>`, the new `setValue(field, value)` is typed per field, and `data`/`submit()` are typed from `mutation`.
  - `validateCurrentStep()` and `validateAll()` are now async.
  - State has a `status` field (`idle | hydrating | validating | submitting | success | error`); `isValidating` and `isSubmitting` are derived from it.
  - New `reset()` clears values, errors, progress and the saved draft.
  - Creating a flow no longer reads storage. Drafts load on `flow.hydrate()`, which `FormFlowProvider` calls in an effect, so server rendering is safe. Drafts only save when values change.
  - Removed `createStateMachine`, `zodAdapter`, `flow.config` and `flow.stateMachine`. Use `getNextStep`/`getPreviousStep`/`isLastStep`, `standardSchemaAdapter` and `flow.getStepFields()` instead.

- d055744: Typed tRPC submits and server drafts.
  - Core: `submitTo` takes a tRPC mutation (`trpc.workspace.create`) or a React Query `useMutation()` result. The schema output must fit the procedure's input, and `submit()` / `data` take its result type. Matched by shape, so core has no tRPC dependency. Setting both `submitTo` and `mutation` throws.
  - New `@epochflow/trpc` package (tRPC v11): `createDraftRouter({ procedure, store, maxBytes })` adds `load`, `save` and `clear` procedures scoped by your context; `trpcDraftStorage(trpc.drafts, { flowId })` is the matching `DraftStorage`; `memoryDraftStore()` for tests and demos. The newest draft wins when devices race.
  - React: drop the unused optional `@trpc/*` peer dependencies.

- 3684b0d: Type hooks from the flow and add selectors (breaking).
  - `useFormFlow<typeof flow>()` replaces `useFormFlow<ValuesType>()`: values, step names (`goTo`, `back`, `currentStep`) and the submit result (`data`, `submit()`) are inferred from the flow. A values type is now rejected.
  - `useFormFlow(flow)` works without a provider, and `useFormFlow(flow, selector)` returns a slice and re-renders only when it changes (shallow equality).
  - `useStepFields<typeof flow>(step)` types the step name; it and `usePersistedDraft` re-render only when their own fields change.
  - `useFormFlowContext<typeof flow>()` takes the flow type too.
  - New exports: `shallowEqual`, `isFormFlow`, and the type helpers `AnyFormFlow`, `FlowValues`, `FlowStep`, `FlowResult`, `FlowOutput`, `FlowStateOf`, `UseFormFlowReturnOf`.

### Patch Changes

- 3759f4b: Release prep for 0.2.0.
  - React: stop bundling `react/jsx-runtime`. The bundled React 18 runtime made elements React 19 would reject, and added about 6 KB gzipped; the package is now about 1.3 KB.
  - Published type declarations no longer include test files.
  - The three packages now version together.

- Updated dependencies [0b13d74]
- Updated dependencies [cda5b92]
- Updated dependencies [3759f4b]
- Updated dependencies [0fa77e1]
- Updated dependencies [d055744]
  - @epochflow/core@0.2.0

All notable changes to `@epochflow/react` are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Release notes are produced by [Changesets](https://github.com/changesets/changesets) when maintainers run `pnpm version-packages`.

## Unreleased

No changelog entries yet — pending first Changesets-driven release.
