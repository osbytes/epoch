import { describe, it, expect } from 'vitest'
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
    },
  })
}

describe('createFormFlow validation', () => {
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
})
