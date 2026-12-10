# @epochflow/trpc

> Server-side drafts for [Epoch Flow](https://github.com/osbytes/epoch) over tRPC v11: users start a form on one device and finish it on another.

```bash
pnpm add @epochflow/trpc @trpc/server @trpc/client
```

**Server**

```typescript
import { createDraftRouter, memoryDraftStore } from '@epochflow/trpc'

export const appRouter = t.router({
  drafts: createDraftRouter({
    procedure: protectedProcedure, // drafts are scoped by its context
    store: memoryDraftStore({ scope: (ctx) => ctx.userId }), // or your database
  }),
})
```

**Client**

```typescript
import { createFormFlow } from '@epochflow/core'
import { trpcDraftStorage } from '@epochflow/trpc'

const flow = createFormFlow({
  schema: OnboardingSchema,
  steps: { workspace: ['workspaceName'], team: ['teamSize'], review: [] },
  drafts: { storage: trpcDraftStorage(trpc.drafts, { flowId: 'onboarding' }) },
  submitTo: trpc.workspace.create,
})
```

See the [Server Drafts guide](https://osbytes.github.io/epoch/server-drafts) and the [API reference](https://osbytes.github.io/epoch/api-reference#epochflow-trpc).

## License

MIT
