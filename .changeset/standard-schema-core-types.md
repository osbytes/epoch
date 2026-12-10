---
'@epochflow/core': minor
'@epochflow/react': minor
---

Typed core and Standard Schema validation (breaking).

- `schema` accepts any Standard Schema (Zod 3.24+ and 4, Valibot, ArkType). Zod is no longer a peer dependency.
- Types are inferred from the schema and steps: step names are a literal union, `setValues` takes `Partial<Values>`, the new `setValue(field, value)` is typed per field, and `data`/`submit()` are typed from `mutation`.
- `validateCurrentStep()` and `validateAll()` are now async.
- State has a `status` field (`idle | hydrating | validating | submitting | success | error`); `isValidating` and `isSubmitting` are derived from it.
- New `reset()` clears values, errors, progress and the saved draft.
- Creating a flow no longer reads storage. Drafts load on `flow.hydrate()`, which `FormFlowProvider` calls in an effect, so server rendering is safe. Drafts only save when values change.
- Removed `createStateMachine`, `zodAdapter`, `flow.config` and `flow.stateMachine`. Use `getNextStep`/`getPreviousStep`/`isLastStep`, `standardSchemaAdapter` and `flow.getStepFields()` instead.
