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
