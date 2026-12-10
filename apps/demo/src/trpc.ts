import { createTRPCClient, httpBatchLink } from '@trpc/client'
import type { AppRouter } from '../server/router'

const USER_STORAGE_KEY = 'epoch-demo-user'
const DEMO_USER_PATTERN = /^[a-zA-Z0-9-]{1,64}$/

function readUserFromUrl(): string | null {
  const fromUrl = new URLSearchParams(window.location.search).get('user')
  return fromUrl !== null && DEMO_USER_PATTERN.test(fromUrl) ? fromUrl : null
}

function readStoredUser(): string | null {
  try {
    const stored = localStorage.getItem(USER_STORAGE_KEY)
    return stored !== null && DEMO_USER_PATTERN.test(stored) ? stored : null
  } catch {
    return null
  }
}

/**
 * The demo has no login. Each browser gets an id, stored locally; opening
 * the app with `?user=<id>` on another device continues as the same user.
 *
 * @returns This browser's demo user id.
 */
function resolveDemoUser(): string {
  const userId =
    readUserFromUrl() ?? readStoredUser() ?? `user-${crypto.randomUUID()}`
  try {
    localStorage.setItem(USER_STORAGE_KEY, userId)
  } catch {
    // Storage blocked: the id lasts for this page load only.
  }
  return userId
}

/** This browser's demo user id. */
export const demoUserId = resolveDemoUser()

/** Typed client for the demo API in `server/router.ts`. */
export const trpc = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: '/trpc',
      headers: { 'x-demo-user': demoUserId },
    }),
  ],
})
