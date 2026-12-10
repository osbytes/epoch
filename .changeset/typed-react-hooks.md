---
'@epochflow/react': minor
---

Type hooks from the flow and add selectors (breaking).

- `useFormFlow<typeof flow>()` replaces `useFormFlow<ValuesType>()`: values, step names (`goTo`, `back`, `currentStep`) and the submit result (`data`, `submit()`) are inferred from the flow. A values type is now rejected.
- `useFormFlow(flow)` works without a provider, and `useFormFlow(flow, selector)` returns a slice and re-renders only when it changes (shallow equality).
- `useStepFields<typeof flow>(step)` types the step name; it and `usePersistedDraft` re-render only when their own fields change.
- `useFormFlowContext<typeof flow>()` takes the flow type too.
- New exports: `shallowEqual`, `isFormFlow`, and the type helpers `AnyFormFlow`, `FlowValues`, `FlowStep`, `FlowResult`, `FlowOutput`, `FlowStateOf`, `UseFormFlowReturnOf`.
