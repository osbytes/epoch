# Server Drafts with tRPC

> Save form progress on your server so users can start on a laptop and finish on their phone.

`@epochflow/trpc` adds three procedures (`load`, `save`, `clear`) to your tRPC v11 router, and a draft storage that calls them from the client. Drafts are scoped by your tRPC context, so each user only sees their own.

A working example lives in the demo: [`apps/demo/server/router.ts`](https://github.com/osbytes/epoch/blob/main/apps/demo/server/router.ts) and [`apps/demo/src/flow.ts`](https://github.com/osbytes/epoch/blob/main/apps/demo/src/flow.ts).

## Install

```bash
pnpm add @epochflow/trpc @trpc/server @trpc/client
```

## 1. Server: mount the draft router

```typescript
import { initTRPC, TRPCError } from '@trpc/server'
import { createDraftRouter } from '@epochflow/trpc'
import { prismaDraftStore } from './prismaDraftStore'

const t = initTRPC.context<{ userId: string | null }>().create()

const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (ctx.userId === null) throw new TRPCError({ code: 'UNAUTHORIZED' })
  return next({ ctx: { userId: ctx.userId } })
})

export const appRouter = t.router({
  drafts: createDraftRouter({
    procedure: protectedProcedure,
    store: prismaDraftStore,
  }),
  workspace: {
    create: protectedProcedure
      .input(OnboardingSchema)
      .mutation(({ input }) => createWorkspace(input)),
  },
})
```

Use an authenticated procedure: the store gets its context (`ctx.userId` above) on every call. The draft router never trusts a user id from the request body.

## 2. Server: keep drafts somewhere

A `DraftStore` has `get`, `set` and `delete`. Each gets the context and a key (`flowId`, `draftId`). For example, with Prisma:

```typescript
import type { DraftStore } from '@epochflow/trpc'
import { parseDraftSnapshot } from '@epochflow/core'

export const prismaDraftStore: DraftStore<{ userId: string }> = {
  get: async (ctx, key) => {
    const row = await prisma.formDraft.findUnique({
      where: { userId_flowId_draftId: { userId: ctx.userId, ...key } },
    })
    return row === null ? null : parseDraftSnapshot(JSON.parse(row.data))
  },
  set: async (ctx, key, snapshot) => {
    const data = JSON.stringify(snapshot)
    await prisma.formDraft.upsert({
      where: { userId_flowId_draftId: { userId: ctx.userId, ...key } },
      create: { userId: ctx.userId, ...key, data },
      update: { data },
    })
  },
  delete: async (ctx, key) => {
    await prisma.formDraft.deleteMany({ where: { userId: ctx.userId, ...key } })
  },
}
```

For tests and demos, `memoryDraftStore({ scope: (ctx) => ctx.userId })` keeps drafts in memory.

## 3. Client: point the flow at the server

```typescript
import { createTRPCClient, httpBatchLink } from '@trpc/client'
import { createFormFlow } from '@epochflow/core'
import { trpcDraftStorage } from '@epochflow/trpc'
import type { AppRouter } from '../server/router'

const trpc = createTRPCClient<AppRouter>({
  links: [httpBatchLink({ url: '/trpc' })],
})

export const onboardingFlow = createFormFlow({
  schema: OnboardingSchema,
  steps: {
    workspace: ['workspaceName', 'urlSlug'],
    team: ['teamSize', 'useCase'],
    review: [],
  },
  drafts: {
    storage: trpcDraftStorage(trpc.drafts, { flowId: 'onboarding' }),
    restore: 'prompt',
  },
  submitTo: trpc.workspace.create,
})
```

`submitTo` takes the tRPC mutation itself. Its input type must accept the schema's output, and `submit()` returns its result type. A React Query `useMutation()` result works too.

With React, `FormFlowProvider` calls `flow.hydrate()` on mount, which loads the draft. Pass `draftId` to `trpcDraftStorage` if a user can have several drafts of the same form.

## How it behaves

- **Saving waits for the load.** A new device never overwrites the saved draft with its empty form.
- **Newest wins.** Each draft carries `updatedAt`. If an older save arrives after a newer one, the server keeps the newer draft and `save` returns `{ saved: false }`.
- **Drafts can be incomplete.** The server checks the draft's shape and size (100 KB by default, `maxBytes` to change), not your form schema. The schema runs on submit.
- **Failures don't block the form.** A failed save sets `draftStatus: 'error'` and `draftError`; the user keeps typing and the next change retries.
- **Submit clears it.** After a successful `submit()`, the draft is deleted.

## Versioning

When the form changes shape, bump `drafts.version`. Older drafts go through `migrate(values, fromVersion)`, or are discarded when there is no `migrate` or it returns `null`.
