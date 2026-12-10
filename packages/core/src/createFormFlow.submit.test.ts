import {
  describe,
  it,
  expect,
  expectTypeOf,
  vi,
  beforeEach,
  afterEach,
} from 'vitest'
import { z } from 'zod'
import { createFormFlow } from './createFormFlow'
import { memoryDraft } from './drafts/memoryDraft'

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
  mutation?: (input: TestData) => Promise<TResult>
) {
  return createFormFlow({
    schema: TestSchema,
    steps: {
      personal: ['firstName', 'lastName'],
      contact: ['email'],
    },
    mutation,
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

  it('should throw when nothing to submit to is configured', async () => {
    await expect(createTestFlow().submit()).rejects.toThrow(
      'Nothing to submit to'
    )
  })

  describe('submitTo', () => {
    it('should call mutate and type data from its result', async () => {
      const procedure = {
        mutate: vi.fn(async (input: TestData) => ({
          id: 7,
          email: input.email,
        })),
      }
      const flow = createFormFlow({
        schema: TestSchema,
        steps: { personal: ['firstName', 'lastName'], contact: ['email'] },
        submitTo: procedure,
      })
      flow.setValues(validValues)

      const data = await flow.submit()

      expect(procedure.mutate).toHaveBeenCalledWith(validValues)
      expect(data).toEqual({ id: 7, email: 'john@example.com' })
      expectTypeOf(flow.store.getState().data).toEqualTypeOf<{
        id: number
        email: string
      } | null>()
    })

    it('should prefer mutateAsync on a React Query mutation result', async () => {
      const mutation = {
        mutate: vi.fn(),
        mutateAsync: vi.fn(async () => 'created'),
      }
      const flow = createFormFlow({
        schema: TestSchema,
        steps: { personal: ['firstName', 'lastName'], contact: ['email'] },
        submitTo: mutation,
      })
      flow.setValues(validValues)

      await expect(flow.submit()).resolves.toBe('created')
      expect(mutation.mutate).not.toHaveBeenCalled()
    })

    it('should reject a procedure whose input does not fit the schema output', () => {
      const procedure = { mutate: async (input: { id: number }) => input.id }
      expectTypeOf(procedure).not.toMatchTypeOf<
        Parameters<
          typeof createFormFlow<TestData, TestData, { all: ['email'] }, number>
        >[0]['submitTo']
      >()
    })

    it('should refuse both submitTo and mutation', () => {
      expect(() =>
        createFormFlow({
          schema: TestSchema,
          steps: { contact: ['email'] },
          submitTo: { mutate: async () => 1 },
          mutation: async () => 1,
        })
      ).toThrow('not both')
    })
  })

  it('should clear the saved draft after a successful submit', async () => {
    const storage = memoryDraft()
    const flow = createFormFlow({
      schema: TestSchema,
      steps: { personal: ['firstName', 'lastName'], contact: ['email'] },
      mutation: async () => 'ok',
      drafts: { storage },
    })
    await flow.hydrate()
    flow.setValues(validValues)
    await flow.flushDraft()
    expect(storage.current()).not.toBeNull()

    await flow.submit()

    expect(storage.current()).toBeNull()
  })
})
