import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { z } from 'zod'
import { createFormFlow } from './createFormFlow'

const TestSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email'),
})

type TestData = z.infer<typeof TestSchema>

const validValues: TestData = {
  firstName: 'John',
  lastName: 'Doe',
  email: 'john@example.com',
}

function createTestFlow<TResult>(
  mutation?: (input: TestData) => Promise<TResult>,
  persistKey?: string
) {
  return createFormFlow({
    schema: TestSchema,
    steps: {
      personal: ['firstName', 'lastName'],
      contact: ['email'],
    },
    mutation,
    persist: persistKey === undefined ? undefined : { key: persistKey },
  })
}

describe('createFormFlow submit', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should call the mutation with parsed data and store the result', async () => {
    const mutation = vi.fn(async () => ({ id: '123' }))
    const flow = createTestFlow(mutation)
    flow.setValues(validValues)

    const result = await flow.submit()

    expect(mutation).toHaveBeenCalledWith(validValues)
    expect(result).toEqual({ id: '123' })
    const state = flow.store.getState()
    expect(state.data).toEqual({ id: '123' })
    expect(state.status).toBe('success')
    expect(state.isSubmitting).toBe(false)
    expect(state.submitError).toBeNull()
    expect(state.isDirty).toBe(false)
  })

  it('should not call the mutation when validation fails', async () => {
    const mutation = vi.fn(async () => ({ id: '123' }))
    const flow = createTestFlow(mutation)
    flow.setValues({ firstName: 'John' })

    const result = await flow.submit()

    expect(result).toBeNull()
    expect(mutation).not.toHaveBeenCalled()
    expect(flow.store.getState().errors).toHaveProperty('email')
    expect(flow.store.getState().status).toBe('idle')
  })

  it('should record a failed mutation as an error', async () => {
    const flow = createTestFlow(async () => {
      throw new Error('Network error')
    })
    flow.setValues(validValues)

    const result = await flow.submit()

    expect(result).toBeNull()
    expect(flow.store.getState().submitError?.message).toBe('Network error')
    expect(flow.store.getState().status).toBe('error')
    expect(flow.store.getState().isDirty).toBe(true)
  })

  it('should wrap non-Error throws in an Error', async () => {
    const flow = createTestFlow(() => Promise.reject('plain string'))
    flow.setValues(validValues)

    await flow.submit()

    expect(flow.store.getState().submitError).toBeInstanceOf(Error)
    expect(flow.store.getState().submitError?.message).toBe('plain string')
  })

  it('should report submitting while the mutation runs', async () => {
    let finish: (value: string) => void = () => undefined
    const flow = createTestFlow(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve
        })
    )
    flow.setValues(validValues)

    const pending = flow.submit()
    await vi.waitFor(() => {
      expect(flow.store.getState().isSubmitting).toBe(true)
    })
    expect(flow.store.getState().status).toBe('submitting')

    finish('done')
    await pending
    expect(flow.store.getState().isSubmitting).toBe(false)
  })

  it('should throw when no mutation is configured', async () => {
    await expect(createTestFlow().submit()).rejects.toThrow(
      'No mutation configured'
    )
  })

  it('should clear the saved draft after a successful submit', async () => {
    const storage = new Map<string, string>()
    globalThis.localStorage = {
      length: 0,
      clear: () => storage.clear(),
      getItem: (key) => storage.get(key) ?? null,
      key: () => null,
      removeItem: (key) => {
        storage.delete(key)
      },
      setItem: (key, value) => {
        storage.set(key, value)
      },
    }
    const flow = createTestFlow(async () => 'ok', 'submit-draft')
    flow.setValues(validValues)
    vi.advanceTimersByTime(1000)
    expect(storage.has('submit-draft')).toBe(true)

    await flow.submit()

    expect(storage.has('submit-draft')).toBe(false)
  })
})
