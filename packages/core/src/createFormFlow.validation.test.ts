import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { z } from 'zod'
import { createFormFlow } from './createFormFlow'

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

const TestSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email'),
})

function createTestFlow(persistKey?: string) {
  return createFormFlow({
    schema: TestSchema,
    steps: {
      personal: ['firstName', 'lastName'],
      contact: ['email'],
    },
    persist: persistKey === undefined ? undefined : { key: persistKey },
  })
}

describe('createFormFlow validation and persistence', () => {
  let mockStorage: MockStorage

  beforeEach(() => {
    mockStorage = new MockStorage()
    globalThis.localStorage = mockStorage
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('validation', () => {
    it('should validate only the current step and store its errors', async () => {
      const flow = createTestFlow()
      flow.setValues({ firstName: '', lastName: '', email: '' })

      const errors = await flow.validateCurrentStep()

      expect(errors).toEqual({
        firstName: ['First name is required'],
        lastName: ['Last name is required'],
      })
      expect(flow.store.getState().errors).toEqual(errors)
    })

    it('should return null and clear errors for a valid step', async () => {
      const flow = createTestFlow()
      await flow.validateCurrentStep()

      flow.setValues({ firstName: 'Ada', lastName: 'Lovelace' })

      expect(await flow.validateCurrentStep()).toBeNull()
      expect(flow.store.getState().errors).toEqual({})
    })

    it('should validate the whole form', async () => {
      const flow = createTestFlow()
      flow.setValues({ firstName: 'Ada', lastName: 'Lovelace' })

      const errors = await flow.validateAll()

      expect(errors).toHaveProperty('email')
      expect(errors).not.toHaveProperty('firstName')
    })

    it('should show the validating status while validation runs', async () => {
      const flow = createTestFlow()
      const statuses: string[] = []
      flow.store.subscribe(() => statuses.push(flow.store.getState().status))

      await flow.validateCurrentStep()

      expect(statuses).toEqual(['validating', 'idle'])
      expect(flow.store.getState().isValidating).toBe(false)
    })
  })

  describe('setValues and setValue', () => {
    it('should merge values and mark the form dirty', () => {
      const flow = createTestFlow()

      flow.setValues({ firstName: 'Ada' })
      flow.setValues({ lastName: 'Lovelace' })

      expect(flow.store.getState().values).toEqual({
        firstName: 'Ada',
        lastName: 'Lovelace',
      })
      expect(flow.store.getState().isDirty).toBe(true)
    })

    it('should set a single field with setValue', () => {
      const flow = createTestFlow()

      flow.setValue('email', 'ada@example.com')

      expect(flow.store.getState().values).toEqual({ email: 'ada@example.com' })
      expect(flow.store.getState().isDirty).toBe(true)
    })
  })

  describe('persistence', () => {
    it('should not read storage until hydrate is called', () => {
      mockStorage.setItem('draft', JSON.stringify({ firstName: 'Ada' }))
      const getItem = vi.spyOn(mockStorage, 'getItem')

      const flow = createTestFlow('draft')

      expect(getItem).not.toHaveBeenCalled()
      expect(flow.store.getState().values).toEqual({})
    })

    it('should restore saved values on hydrate', () => {
      mockStorage.setItem('draft', JSON.stringify({ firstName: 'Ada' }))
      const flow = createTestFlow('draft')

      flow.hydrate()

      expect(flow.store.getState().values).toEqual({ firstName: 'Ada' })
      expect(flow.store.getState().isDirty).toBe(false)
    })

    it('should drop saved fields the flow does not know', () => {
      mockStorage.setItem(
        'draft',
        JSON.stringify({ firstName: 'Ada', password: 'secret' })
      )
      const flow = createTestFlow('draft')

      flow.hydrate()

      expect(flow.store.getState().values).toEqual({ firstName: 'Ada' })
    })

    it('should ignore malformed drafts', () => {
      mockStorage.setItem('draft', '["not", "an", "object"]')
      const flow = createTestFlow('draft')

      flow.hydrate()

      expect(flow.store.getState().values).toEqual({})
    })

    it('should only hydrate once', () => {
      mockStorage.setItem('draft', JSON.stringify({ firstName: 'Ada' }))
      const flow = createTestFlow('draft')

      flow.hydrate()
      flow.setValues({ firstName: 'Grace' })
      flow.hydrate()

      expect(flow.store.getState().values).toEqual({ firstName: 'Grace' })
    })

    it('should auto-save values after the debounce', () => {
      const flow = createTestFlow('draft')

      flow.setValues({ firstName: 'Ada' })
      vi.advanceTimersByTime(1000)

      expect(mockStorage.getItem('draft')).toBe(
        JSON.stringify({ firstName: 'Ada' })
      )
    })

    it('should expose a null persistEngine when persistence is off', () => {
      expect(createTestFlow().persistEngine).toBeNull()
      expect(createTestFlow('draft').persistEngine).not.toBeNull()
    })
  })

  describe('reset', () => {
    it('should restore the initial state and clear the draft', () => {
      const flow = createTestFlow('draft')
      flow.setValues({ firstName: 'Ada' })
      flow.next()
      vi.advanceTimersByTime(1000)

      flow.reset()
      vi.advanceTimersByTime(1000)

      const state = flow.store.getState()
      expect(state.values).toEqual({})
      expect(state.currentStep).toBe('personal')
      expect(state.visitedSteps).toEqual(['personal'])
      expect(state.isDirty).toBe(false)
      expect(mockStorage.getItem('draft')).toBeNull()
    })
  })
})
