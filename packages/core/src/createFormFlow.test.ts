import { describe, it, expect, expectTypeOf, vi } from 'vitest'
import { z } from 'zod'
import { createFormFlow } from './createFormFlow'

const TestSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email'),
})

function createTestFlow() {
  return createFormFlow({
    schema: TestSchema,
    steps: {
      personal: ['firstName', 'lastName'],
      contact: ['email'],
      review: [],
    },
  })
}

describe('createFormFlow navigation', () => {
  it('should start on the first step with it marked visited', () => {
    const flow = createTestFlow()
    const state = flow.store.getState()

    expect(state.currentStep).toBe('personal')
    expect(state.visitedSteps).toEqual(['personal'])
    expect(state.status).toBe('idle')
  })

  it('should expose step names in order', () => {
    expect(createTestFlow().stepNames).toEqual([
      'personal',
      'contact',
      'review',
    ])
  })

  it('should move forward and back', () => {
    const flow = createTestFlow()

    expect(flow.next()).toBe('contact')
    expect(flow.next()).toBe('review')
    expect(flow.back()).toBe('contact')
    expect(flow.store.getState().currentStep).toBe('contact')
  })

  it('should return null at either end', () => {
    const flow = createTestFlow()

    expect(flow.back()).toBeNull()
    flow.goTo('review')
    expect(flow.next()).toBeNull()
    expect(flow.store.getState().currentStep).toBe('review')
  })

  it('should jump with goTo and reject unknown steps at runtime', () => {
    const flow = createTestFlow()
    expect(flow.goTo('review')).toBe('review')
    expect(Reflect.apply(flow.goTo, undefined, ['missing'])).toBeNull()
  })

  it('should track visited steps without duplicates', () => {
    const flow = createTestFlow()

    flow.next()
    flow.back()
    flow.next()

    expect(flow.store.getState().visitedSteps).toEqual(['personal', 'contact'])
  })

  it('should report canNext, canBack and canSubmit for the current step', () => {
    const flow = createTestFlow()

    expect([flow.canNext(), flow.canBack(), flow.canSubmit()]).toEqual([
      true,
      false,
      false,
    ])
    flow.goTo('review')
    expect([flow.canNext(), flow.canBack(), flow.canSubmit()]).toEqual([
      false,
      true,
      true,
    ])
  })

  it('should notify subscribers on navigation', () => {
    const flow = createTestFlow()
    const listener = vi.fn()

    flow.store.subscribe(listener)
    flow.next()

    expect(listener).toHaveBeenCalled()
  })

  it('should return the fields for a step', () => {
    const flow = createTestFlow()

    expect(flow.getStepFields('personal')).toEqual(['firstName', 'lastName'])
    expect(flow.getStepFields('review')).toEqual([])
  })

  it('should throw when there are no steps', () => {
    expect(() => createFormFlow({ schema: TestSchema, steps: {} })).toThrow(
      'createFormFlow needs at least one step.'
    )
  })
})

describe('createFormFlow types', () => {
  it('should infer step names as a literal union', () => {
    const flow = createTestFlow()

    expectTypeOf(flow.goTo)
      .parameter(0)
      .toEqualTypeOf<'personal' | 'contact' | 'review'>()
    expectTypeOf(flow.store.getState().currentStep).toEqualTypeOf<
      'personal' | 'contact' | 'review'
    >()
  })

  it('should infer value and submit types from the schema', () => {
    const TransformSchema = z.object({
      age: z.string().transform((value) => Number(value)),
    })
    const flow = createFormFlow({
      schema: TransformSchema,
      steps: { only: ['age'] },
      mutation: async (input) => ({ received: input.age }),
    })

    expectTypeOf(flow.setValues)
      .parameter(0)
      .toEqualTypeOf<Partial<{ age: string }>>()
    expectTypeOf(flow.submit).returns.resolves.toEqualTypeOf<{
      received: number
    } | null>()
  })

  it('should type setValue by field', () => {
    const flow = createTestFlow()

    expectTypeOf(flow.setValue<'email'>)
      .parameter(1)
      .toEqualTypeOf<string>()
  })
})

describe('createFormFlow without a browser', () => {
  it('should create and hydrate a persisted flow when localStorage is missing', () => {
    const originalStorage = globalThis.localStorage
    Reflect.deleteProperty(globalThis, 'localStorage')

    try {
      const flow = createFormFlow({
        schema: TestSchema,
        steps: { personal: ['firstName'] },
        persist: { key: 'ssr-draft' },
      })
      expect(() => flow.hydrate()).not.toThrow()
      expect(flow.store.getState().values).toEqual({})
    } finally {
      globalThis.localStorage = originalStorage
    }
  })
})
