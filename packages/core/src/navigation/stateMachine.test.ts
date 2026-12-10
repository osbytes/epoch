import { describe, it, expect } from 'vitest'
import { getNextStep, getPreviousStep, isLastStep } from './stateMachine'

type StepName = 'personal' | 'contact' | 'review'
const steps: readonly StepName[] = ['personal', 'contact', 'review']

describe('getNextStep', () => {
  it('should return the following step', () => {
    expect(getNextStep(steps, 'personal')).toBe('contact')
    expect(getNextStep(steps, 'contact')).toBe('review')
  })

  it('should return null on the last step', () => {
    expect(getNextStep(steps, 'review')).toBeNull()
  })

  it('should return null for an unknown step', () => {
    expect(getNextStep<string>(steps, 'missing')).toBeNull()
  })

  it('should return null for an empty step list', () => {
    expect(getNextStep<string>([], 'personal')).toBeNull()
  })
})

describe('getPreviousStep', () => {
  it('should return the step before', () => {
    expect(getPreviousStep(steps, 'review')).toBe('contact')
    expect(getPreviousStep(steps, 'contact')).toBe('personal')
  })

  it('should return null on the first step', () => {
    expect(getPreviousStep(steps, 'personal')).toBeNull()
  })

  it('should return null for an unknown step', () => {
    expect(getPreviousStep<string>(steps, 'missing')).toBeNull()
  })
})

describe('isLastStep', () => {
  it('should be true only on the last step', () => {
    expect(isLastStep(steps, 'review')).toBe(true)
    expect(isLastStep(steps, 'personal')).toBe(false)
  })

  it('should be true for a single-step flow', () => {
    expect(isLastStep(['only'], 'only')).toBe(true)
  })

  it('should be false for an empty step list', () => {
    expect(isLastStep<string>([], 'personal')).toBe(false)
  })
})

describe('navigation with inactive steps', () => {
  const isActive = (stepName: StepName): boolean => stepName !== 'contact'

  it('should skip inactive steps forward and back', () => {
    expect(getNextStep(steps, 'personal', isActive)).toBe('review')
    expect(getPreviousStep(steps, 'review', isActive)).toBe('personal')
  })

  it('should treat the last active step as the last step', () => {
    const onlyFirst = (stepName: StepName): boolean => stepName === 'personal'

    expect(isLastStep(steps, 'personal', onlyFirst)).toBe(true)
  })

  it('should still navigate away from an inactive current step', () => {
    expect(getNextStep(steps, 'contact', isActive)).toBe('review')
    expect(getPreviousStep(steps, 'contact', isActive)).toBe('personal')
  })
})
