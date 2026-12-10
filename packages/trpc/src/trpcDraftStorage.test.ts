import { describe, it, expect, vi } from 'vitest'
import { trpcDraftStorage } from './trpcDraftStorage'
import type { DraftProceduresClient } from './trpcDraftStorage'

const snapshot = {
  version: 1,
  step: 'one',
  values: { name: 'Ada' },
  updatedAt: 5,
}

function createClient(loaded: unknown) {
  const client = {
    load: { query: vi.fn(async () => loaded) },
    save: { mutate: vi.fn(async () => ({ saved: true, updatedAt: 5 })) },
    clear: { mutate: vi.fn(async () => undefined) },
  } satisfies DraftProceduresClient
  return client
}

describe('trpcDraftStorage', () => {
  it('should load with the flow id and the default draft id', async () => {
    const client = createClient(snapshot)
    const storage = trpcDraftStorage(client, { flowId: 'onboarding' })

    await expect(storage.load()).resolves.toEqual(snapshot)
    expect(client.load.query).toHaveBeenCalledWith({
      flowId: 'onboarding',
      draftId: 'default',
    })
  })

  it('should pass a custom draft id to every call', async () => {
    const client = createClient(null)
    const storage = trpcDraftStorage(client, {
      flowId: 'onboarding',
      draftId: 'team-2',
    })

    await storage.save(snapshot)
    await storage.clear()

    const expectedKey = { flowId: 'onboarding', draftId: 'team-2' }
    expect(client.save.mutate).toHaveBeenCalledWith({
      ...expectedKey,
      snapshot,
    })
    expect(client.clear.mutate).toHaveBeenCalledWith(expectedKey)
  })

  it('should treat a malformed response as no draft', async () => {
    const storage = trpcDraftStorage(createClient({ unexpected: true }), {
      flowId: 'onboarding',
    })
    await expect(storage.load()).resolves.toBeNull()
  })

  it('should let request errors reach the flow', async () => {
    const client = createClient(null)
    client.save.mutate.mockRejectedValueOnce(new Error('Network down'))
    const storage = trpcDraftStorage(client, { flowId: 'onboarding' })

    await expect(storage.save(snapshot)).rejects.toThrow('Network down')
  })
})
