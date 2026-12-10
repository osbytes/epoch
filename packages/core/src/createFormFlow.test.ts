import { describe, it, expect, expectTypeOf, vi } from 'vitest'
import { z } from 'zod'
import { createFormFlow } from './createFormFlow'
import { localStorageDraft } from './drafts/localStorageDraft'

const TestSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email'),
})

function createTestFlow(validateOnNext = false) {
  return createFormFlow({
    schema: TestSchema,
    steps: {
      personal: ['firstName', 'lastName'],
      contact: ['email'],
      review: [],
    },
    validateOnNext,
  })
}

describe('createFormFlow navigation', () => {
  it('should start on the first step with it marked visited', () => {
    const flow = createTestFlow()
    const state = flow.store.getState()

    expect(state.currentStep).toBe('personal')
    expect(state.visitedSteps).toEqual(['personal'])
    expect(state.activeSteps).toEqual(['personal', 'contact', 'review'])
    expect(state.status).toBe('idle')
  })

  it('should expose step names in order', () => {
    expect(createTestFlow().stepNames).toEqual([
      'personal',
      'contact',
      'review',
    ])
  })

  it('should move forward and back', async () => {
    const flow = createTestFlow()

    expect(await flow.next()).toEqual({ ok: true, step: 'contact' })
    expect(await flow.next()).toEqual({ ok: true, step: 'review' })
    expect(flow.back()).toBe('contact')
    expect(flow.store.getState().currentStep).toBe('contact')
  })

  it('should report the end and the start', async () => {
    const flow = createTestFlow()

    expect(flow.back()).toBeNull()
    await flow.goTo('review')
    expect(await flow.next()).toEqual({ ok: false, reason: 'end' })
    expect(flow.store.getState().currentStep).toBe('review')
  })

  it('should jump with goTo and reject unknown steps at runtime', async () => {
    const flow = createTestFlow()

    expect(await flow.goTo('review')).toEqual({ ok: true, step: 'review' })
    expect(await Reflect.apply(flow.goTo, undefined, ['missing'])).toEqual({
      ok: false,
      reason: 'unknown',
    })
  })

  it('should track visited steps without duplicates', async () => {
    const flow = createTestFlow()

    await flow.next()
    flow.back()
    await flow.next()

    expect(flow.store.getState().visitedSteps).toEqual(['personal', 'contact'])
  })

  it('should report canNext, canBack and canSubmit for the current step', async () => {
    const flow = createTestFlow()

    expect([flow.canNext(), flow.canBack(), flow.canSubmit()]).toEqual([
      true,
      false,
      false,
    ])
    await flow.goTo('review')
    expect([flow.canNext(), flow.canBack(), flow.canSubmit()]).toEqual([
      false,
      true,
      true,
    ])
  })

  it('should notify subscribers on navigation', async () => {
    const flow = createTestFlow()
    const listener = vi.fn()

    flow.store.subscribe(listener)
    await flow.next()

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

describe('createFormFlow guards', () => {
  it('should not move past an invalid step', async () => {
    const flow = createTestFlow(true)
    flow.setValues({ firstName: '', lastName: 'Lovelace' })

    const result = await flow.next()

    expect(result).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { firstName: ['First name is required'] },
    })
    expect(flow.store.getState().currentStep).toBe('personal')
    expect(flow.store.getState().errors).toEqual({
      firstName: ['First name is required'],
    })
  })

  it('should move on once the step is valid', async () => {
    const flow = createTestFlow(true)
    flow.setValues({ firstName: 'Ada', lastName: 'Lovelace' })

    expect(await flow.next()).toEqual({ ok: true, step: 'contact' })
  })

  it('should not jump forward over invalid steps', async () => {
    const flow = createTestFlow(true)
    flow.setValues({ firstName: 'Ada', lastName: 'Lovelace', email: 'nope' })

    const result = await flow.goTo('review')

    expect(result).toEqual({
      ok: false,
      reason: 'invalid',
      errors: { email: ['Invalid email'] },
    })
    expect(flow.store.getState().currentStep).toBe('personal')
  })

  it('should jump forward when every step before the target is valid', async () => {
    const flow = createTestFlow(true)
    flow.setValues({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
    })

    expect(await flow.goTo('review')).toEqual({ ok: true, step: 'review' })
  })

  it('should skip validation with allowSkip', async () => {
    const flow = createTestFlow(true)

    expect(await flow.goTo('review', { allowSkip: true })).toEqual({
      ok: true,
      step: 'review',
    })
  })

  it('should always allow going back or to a visited step', async () => {
    const flow = createTestFlow(true)
    await flow.goTo('review', { allowSkip: true })
    flow.setValues({ firstName: '' })

    expect(await flow.goTo('personal')).toEqual({ ok: true, step: 'personal' })
    expect(await flow.goTo('review')).toEqual({ ok: true, step: 'review' })
  })

  it('should run a step validator only after its fields pass', async () => {
    const checkSlug = vi.fn(async (values: Partial<{ slug: string }>) =>
      values.slug === 'taken' ? { slug: ['That URL is taken'] } : null
    )
    const flow = createFormFlow({
      schema: z.object({ slug: z.string().min(1, 'Required') }),
      steps: {
        workspace: { fields: ['slug'], validate: checkSlug },
        done: [],
      },
    })

    flow.setValues({ slug: '' })
    expect(await flow.next()).toMatchObject({
      ok: false,
      errors: { slug: ['Required'] },
    })
    expect(checkSlug).not.toHaveBeenCalled()

    flow.setValues({ slug: 'taken' })
    expect(await flow.next()).toMatchObject({
      ok: false,
      errors: { slug: ['That URL is taken'] },
    })

    flow.setValues({ slug: 'free' })
    expect(await flow.next()).toEqual({ ok: true, step: 'done' })
  })

  it('should return to idle and rethrow when a step validator throws', async () => {
    const flow = createFormFlow({
      schema: z.object({ slug: z.string() }),
      steps: {
        workspace: {
          fields: ['slug'],
          validate: async () => {
            throw new Error('Network down')
          },
        },
        done: [],
      },
    })
    flow.setValues({ slug: 'acme' })

    await expect(flow.next()).rejects.toThrow('Network down')
    expect(flow.store.getState().status).toBe('idle')
  })
})

describe('createFormFlow branching', () => {
  const TeamSchema = z.object({
    teamSize: z.enum(['solo', 'team']),
    emails: z.array(z.string().email()).optional(),
    notes: z.string().optional(),
  })

  function createBranchingFlow() {
    return createFormFlow({
      schema: TeamSchema,
      steps: {
        team: ['teamSize'],
        invite: {
          fields: ['emails'],
          when: (values) => values.teamSize === 'team',
        },
        review: ['notes'],
      },
      mutation: async (input) => input,
    })
  }

  it('should skip inactive steps going forward and back', async () => {
    const flow = createBranchingFlow()
    flow.setValues({ teamSize: 'solo' })

    expect(flow.store.getState().activeSteps).toEqual(['team', 'review'])
    expect(await flow.next()).toEqual({ ok: true, step: 'review' })
    expect(flow.back()).toBe('team')
  })

  it('should include a step once its condition passes', async () => {
    const flow = createBranchingFlow()
    flow.setValues({ teamSize: 'team' })

    expect(flow.isStepActive('invite')).toBe(true)
    expect(await flow.next()).toEqual({ ok: true, step: 'invite' })
  })

  it('should refuse to jump to an inactive step', async () => {
    const flow = createBranchingFlow()
    flow.setValues({ teamSize: 'solo' })

    expect(await flow.goTo('invite', { allowSkip: true })).toEqual({
      ok: false,
      reason: 'inactive',
    })
  })

  it('should leave fields of inactive steps out of the submitted values', async () => {
    const flow = createBranchingFlow()
    flow.setValues({ teamSize: 'team', emails: ['a@example.com'] })
    flow.setValues({ teamSize: 'solo' })

    expect(await flow.submit()).toEqual({ teamSize: 'solo' })
  })

  it('should base canSubmit on the last active step', async () => {
    const flow = createBranchingFlow()
    flow.setValues({ teamSize: 'solo' })
    await flow.next()

    expect(flow.canSubmit()).toBe(true)
    expect(flow.canNext()).toBe(false)
  })

  it('should start on the first active step', () => {
    const flow = createFormFlow({
      schema: TeamSchema,
      steps: {
        intro: { fields: [], when: () => false },
        team: ['teamSize'],
      },
    })

    expect(flow.store.getState().currentStep).toBe('team')
  })

  it('should type step conditions with the form values', () => {
    createFormFlow({
      schema: TeamSchema,
      steps: {
        team: {
          fields: ['teamSize'],
          when: (values) => {
            expectTypeOf(values.teamSize).toEqualTypeOf<
              'solo' | 'team' | undefined
            >()
            return true
          },
        },
      },
    })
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
  it('should create and hydrate a localStorage draft flow when localStorage is missing', async () => {
    const originalStorage = globalThis.localStorage
    Reflect.deleteProperty(globalThis, 'localStorage')

    try {
      const flow = createFormFlow({
        schema: TestSchema,
        steps: { personal: ['firstName'] },
        drafts: { storage: localStorageDraft({ key: 'ssr-draft' }) },
      })
      await expect(flow.hydrate()).resolves.toBeUndefined()
      expect(flow.store.getState().values).toEqual({})
      expect(flow.store.getState().draftStatus).toBe('ready')
    } finally {
      globalThis.localStorage = originalStorage
    }
  })
})
