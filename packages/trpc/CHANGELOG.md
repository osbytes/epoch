# @epochflow/trpc

## 0.2.0

### Minor Changes

- d055744: Typed tRPC submits and server drafts.
  - Core: `submitTo` takes a tRPC mutation (`trpc.workspace.create`) or a React Query `useMutation()` result. The schema output must fit the procedure's input, and `submit()` / `data` take its result type. Matched by shape, so core has no tRPC dependency. Setting both `submitTo` and `mutation` throws.
  - New `@epochflow/trpc` package (tRPC v11): `createDraftRouter({ procedure, store, maxBytes })` adds `load`, `save` and `clear` procedures scoped by your context; `trpcDraftStorage(trpc.drafts, { flowId })` is the matching `DraftStorage`; `memoryDraftStore()` for tests and demos. The newest draft wins when devices race.
  - React: drop the unused optional `@trpc/*` peer dependencies.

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
