import { initTRPC, TRPCError } from '@trpc/server'
import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { createTRPCClient, httpLink } from '@trpc/client'
import { z } from 'zod'
import { createDraftRouter } from '../createDraftRouter'
import { memoryDraftStore } from '../memoryDraftStore'

/** Request context: who is signed in. */
export interface TestContext {
  userId: string | null
}

export const OnboardingSchema = z.object({
  workspaceName: z.string().min(1),
  urlSlug: z.string().min(1),
  teamSize: z.enum(['1-5', '6-20']),
})

const trpcRoot = initTRPC.context<TestContext>().create()

const protectedProcedure = trpcRoot.procedure.use(({ ctx, next }) => {
  if (ctx.userId === null) throw new TRPCError({ code: 'UNAUTHORIZED' })
  return next({ ctx: { userId: ctx.userId } })
})

/** Builds a fresh router and store, so tests don't share drafts. */
export function createTestServer(maxBytes?: number) {
  const store = memoryDraftStore<{ userId: string }>({
    scope: (ctx) => ctx.userId,
  })
  const createdWorkspaces: unknown[] = []

  const appRouter = trpcRoot.router({
    drafts: createDraftRouter({
      procedure: protectedProcedure,
      store,
      maxBytes,
    }),
    workspace: {
      create: protectedProcedure
        .input(OnboardingSchema)
        .mutation(({ input }) => {
          createdWorkspaces.push(input)
          return { id: createdWorkspaces.length, slug: input.urlSlug }
        }),
    },
  })

  /** A tRPC client for one user that talks to the router without a network. */
  function createClient(userId: string | null) {
    return createTRPCClient<typeof appRouter>({
      links: [
        httpLink({
          url: 'http://epoch.test/trpc',
          fetch: (url, init) =>
            fetchRequestHandler({
              endpoint: '/trpc',
              req: new Request(url, {
                method: init?.method,
                headers: init?.headers,
                body: init?.body,
              }),
              router: appRouter,
              createContext: () => ({ userId }),
            }),
        }),
      ],
    })
  }

  /** Sends a mutation as raw JSON, bypassing the client's input types. */
  function sendRaw(
    userId: string | null,
    path: string,
    input: unknown
  ): Promise<Response> {
    return fetchRequestHandler({
      endpoint: '/trpc',
      req: new Request(`http://epoch.test/trpc/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      }),
      router: appRouter,
      createContext: () => ({ userId }),
    })
  }

  return { appRouter, store, createdWorkspaces, createClient, sendRaw }
}
