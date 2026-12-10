import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { getBrowserStorage, localStorageDraft } from './localStorageDraft'
import { memoryDraft } from './memoryDraft'
import { parseDraftSnapshot } from './snapshot'
import type { DraftSnapshot } from './types'

const draft: DraftSnapshot = {
  version: 1,
  step: 'personal',
  values: { firstName: 'Ada' },
  updatedAt: 10,
}

class MockStorage implements Storage {
  private data: Record<string, string> = {}

  get length(): number {
    return Object.keys(this.data).length
  }

  getItem(key: string): string | null {
    return this.data[key] ?? null
  }

  setItem(key: string, value: string): void {
    this.data[key] = value
  }

  removeItem(key: string): void {
    delete this.data[key]
  }

  clear(): void {
    this.data = {}
  }

  key(index: number): string | null {
    return Object.keys(this.data)[index] ?? null
  }
}

describe('parseDraftSnapshot', () => {
  it('should accept a valid snapshot', () => {
    expect(parseDraftSnapshot(draft)).toEqual(draft)
  })

  it.each([
    null,
    'text',
    [],
    { ...draft, version: '1' },
    { ...draft, step: 3 },
    { ...draft, values: [] },
    { ...draft, updatedAt: undefined },
  ])('should reject %j', (raw) => {
    expect(parseDraftSnapshot(raw)).toBeNull()
  })
})

describe('localStorageDraft', () => {
  const originalStorage = globalThis.localStorage
  let mockStorage: MockStorage

  beforeEach(() => {
    mockStorage = new MockStorage()
    globalThis.localStorage = mockStorage
  })

  afterEach(() => {
    globalThis.localStorage = originalStorage
  })

  it('should save, load and clear a draft', async () => {
    const storage = localStorageDraft({ key: 'draft' })

    await storage.save(draft)
    expect(await storage.load()).toEqual(draft)

    await storage.clear()
    expect(await storage.load()).toBeNull()
  })

  it('should return null for malformed data', async () => {
    mockStorage.setItem('draft', '{not json')
    expect(await localStorageDraft({ key: 'draft' }).load()).toBeNull()

    mockStorage.setItem('draft', JSON.stringify({ firstName: 'old format' }))
    expect(await localStorageDraft({ key: 'draft' }).load()).toBeNull()
  })

  it('should do nothing without localStorage', async () => {
    Reflect.deleteProperty(globalThis, 'localStorage')
    const storage = localStorageDraft({ key: 'draft' })

    expect(getBrowserStorage()).toBeNull()
    await expect(storage.save(draft)).resolves.toBeUndefined()
    expect(await storage.load()).toBeNull()
    await expect(storage.clear()).resolves.toBeUndefined()
  })
})

describe('memoryDraft', () => {
  it('should start with the initial snapshot and replace it on save', async () => {
    const storage = memoryDraft(draft)
    expect(await storage.load()).toEqual(draft)

    await storage.save({ ...draft, step: 'contact' })
    expect(storage.current()?.step).toBe('contact')

    await storage.clear()
    expect(storage.current()).toBeNull()
  })
})
