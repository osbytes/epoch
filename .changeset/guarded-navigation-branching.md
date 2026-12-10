---
'@epochflow/core': minor
'@epochflow/react': minor
---

Guarded navigation and branching steps (breaking).

- `next()` validates the current step before moving on and returns a `NavigationResult` (`{ ok: true, step }` or `{ ok: false, reason, errors? }`). It is now async.
- `goTo(step, { allowSkip })` is async. Going back or to a visited step always works; jumping forward validates every active step in between unless `allowSkip` is set. Set `validateOnNext: false` to turn the guards off.
- Steps can be a `StepDefinition`: `{ fields, when?, validate? }`. `when` makes a step conditional (skipped by navigation, refused by `goTo`, its fields left out of `submit`). `validate` runs async or server checks after the step's fields pass.
- New `activeSteps` in state, `flow.isStepActive(step)`, and `isActive` from `useStepFields`.
- Navigation helpers take an optional `isActive` predicate.
