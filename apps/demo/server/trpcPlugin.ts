import { createHTTPHandler } from '@trpc/server/adapters/standalone'
import type { Plugin } from 'vite'
import { appRouter, readDemoUser } from './router'

const BASE_PATH = '/trpc/'

/**
 * Serves the demo's tRPC API at `/trpc` from the Vite dev and preview
 * servers, so the demo needs no separate backend.
 *
 * @returns A Vite plugin.
 */
export function trpcPlugin(): Plugin {
  const handler = createHTTPHandler({
    router: appRouter,
    basePath: BASE_PATH,
    createContext: ({ req }) => ({
      userId: readDemoUser(req.headers['x-demo-user']),
    }),
  })

  return {
    name: 'epoch-demo-trpc',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith(BASE_PATH)) handler(req, res)
        else next()
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith(BASE_PATH)) handler(req, res)
        else next()
      })
    },
  }
}
