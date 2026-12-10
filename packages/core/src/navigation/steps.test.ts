import { describe, it, expect } from 'vitest'
import { isStepActive, mergeErrors, toStepDefinition } from './steps'
import type { StepDefinition } from '../types'

interface Values {
  name: string
  plan: 'free' | 'paid'
}

describe('toStepDefinition', () => {
  it('should wrap a field list', () => {
    expect(toStepDefinition<Values>(['name'])).toEqual({ fields: ['name'] })
  })

  it('should keep a full definition as it is', () => {
    const definition: StepDefinition<Values> = {
      fields: ['plan'],
      when: () => true,
    }
    expect(toStepDefinition<Values>(definition)).toBe(definition)
  })
})

describe('isStepActive', () => {
  it('should be active without a condition', () => {
    expect(isStepActive<Values>({ fields: [] }, {})).toBe(true)
  })

  it('should follow the condition', () => {
    const billing = {
      fields: [],
      when: (values: Partial<Values>) => values.plan === 'paid',
    }
    expect(isStepActive<Values>(billing, { plan: 'paid' })).toBe(true)
    expect(isStepActive<Values>(billing, { plan: 'free' })).toBe(false)
  })
})

describe('mergeErrors', () => {
  it('should return null when there are no errors', () => {
    expect(mergeErrors(null, undefined, {})).toBeNull()
  })

  it('should combine messages for the same path', () => {
    expect(
      mergeErrors(
        { name: ['Too short'] },
        { name: ['Taken'], plan: ['Pick one'] }
      )
    ).toEqual({ name: ['Too short', 'Taken'], plan: ['Pick one'] })
  })

  it('should drop empty message lists', () => {
    expect(mergeErrors({ name: [] })).toBeNull()
  })
})
