import { initTRPC, TRPCError } from '@trpc/server'
import { createDraftRouter, memoryDraftStore } from '@epochflow/trpc'
import { z } from 'zod'
import { OnboardingSchema } from '../src/schema'

/** Request context: the demo user from the `x-demo-user` header. */
export interface DemoContext {
  userId: string | null
}

/** Slugs the demo treats as taken, to show a server-side step check. */
export const TAKEN_SLUGS: ReadonlySet<string> = new Set(['admin', 'epoch'])

const DEMO_USER_PATTERN = /^[a-zA-Z0-9-]{1,64}$/

/**
 * Reads the demo user id from a header value. The demo has no real login:
 * the browser picks an id, and `?user=<id>` lets a second device use it.
 *
 * @param header - The raw `x-demo-user` header.
 * @returns The user id, or `null` when missing or malformed.
 */
export function readDemoUser(
  header: string | string[] | undefined
): string | null {
  return typeof header === 'string' && DEMO_USER_PATTERN.test(header)
    ? header
    : null
}

const trpcRoot = initTRPC.context<DemoContext>().create()

const demoUserProcedure = trpcRoot.procedure.use(({ ctx, next }) => {
  if (ctx.userId === null) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'Missing x-demo-user',
    })
  }
  return next({ ctx: { userId: ctx.userId } })
})

// In memory: drafts last as long as the dev server process.
const draftStore = memoryDraftStore<{ userId: string }>({
  scope: (ctx) => ctx.userId,
})

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds)
  })
}

export const appRouter = trpcRoot.router({
  drafts: createDraftRouter({
    procedure: demoUserProcedure,
    store: draftStore,
  }),
  workspace: {
    isSlugAvailable: demoUserProcedure
      .input(z.object({ slug: z.string() }))
      .query(({ input }) => !TAKEN_SLUGS.has(input.slug)),
    create: demoUserProcedure
      .input(OnboardingSchema)
      .mutation(async ({ input }) => {
        // Slow enough to see the submitting state.
        await wait(1200)
        if (TAKEN_SLUGS.has(input.urlSlug)) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'That URL is taken',
          })
        }
        const workspaceId = `ws_${Math.random().toString(36).slice(2, 10)}`
        return { success: true, workspaceId }
      }),
  },
})

/** The demo API's type, imported by the client. */
export type AppRouter = typeof appRouter
