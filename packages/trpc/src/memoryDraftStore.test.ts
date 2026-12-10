import { describe, it, expect } from 'vitest'
import { memoryDraftStore } from './memoryDraftStore'

const key = { flowId: 'onboarding', draftId: 'default' }
const snapshot = { version: 1, step: 'one', values: {}, updatedAt: 1 }

describe('memoryDraftStore', () => {
  it('should store, read and delete drafts', async () => {
    const store = memoryDraftStore()

    expect(await store.get(null, key)).toBeNull()
    await store.set(null, key, snapshot)
    expect(await store.get(null, key)).toEqual(snapshot)
    expect(store.size()).toBe(1)

    await store.delete(null, key)
    expect(store.size()).toBe(0)
  })

  it('should scope drafts with the scope function', async () => {
    const store = memoryDraftStore<{ userId: string }>({
      scope: (ctx) => ctx.userId,
    })

    await store.set({ userId: 'ada' }, key, snapshot)

    expect(await store.get({ userId: 'grace' }, key)).toBeNull()
    expect(await store.get({ userId: 'ada' }, key)).toEqual(snapshot)
  })

  it('should not mix up keys that contain separators', async () => {
    const store = memoryDraftStore()
    await store.set(null, { flowId: 'a:b', draftId: 'c' }, snapshot)
    expect(await store.get(null, { flowId: 'a', draftId: 'b:c' })).toBeNull()
  })
})
