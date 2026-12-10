---
'@epochflow/core': minor
'@epochflow/react': minor
'@epochflow/trpc': minor
---

Typed tRPC submits and server drafts.

- Core: `submitTo` takes a tRPC mutation (`trpc.workspace.create`) or a React Query `useMutation()` result. The schema output must fit the procedure's input, and `submit()` / `data` take its result type. Matched by shape, so core has no tRPC dependency. Setting both `submitTo` and `mutation` throws.
- New `@epochflow/trpc` package (tRPC v11): `createDraftRouter({ procedure, store, maxBytes })` adds `load`, `save` and `clear` procedures scoped by your context; `trpcDraftStorage(trpc.drafts, { flowId })` is the matching `DraftStorage`; `memoryDraftStore()` for tests and demos. The newest draft wins when devices race.
- React: drop the unused optional `@trpc/*` peer dependencies.
