import { describe, it, expect } from 'vitest'
import { createSaveInputParser, MAX_ID_LENGTH, parseDraftKey } from './parsers'

const snapshot = { version: 1, step: 'one', values: {}, updatedAt: 1 }

describe('parseDraftKey', () => {
  it('should return the key', () => {
    expect(parseDraftKey({ flowId: 'onboarding', draftId: 'default' })).toEqual(
      { flowId: 'onboarding', draftId: 'default' }
    )
  })

  it('should drop extra fields', () => {
    expect(
      parseDraftKey({ flowId: 'a1', draftId: 'b2', userId: 'someone-else' })
    ).toEqual({ flowId: 'a1', draftId: 'b2' })
  })

  it.each([
    null,
    'onboarding',
    [],
    {},
    { flowId: 'onboarding' },
    { flowId: '', draftId: 'default' },
    { flowId: 3, draftId: 'default' },
    { flowId: 'f'.repeat(MAX_ID_LENGTH + 1), draftId: 'default' },
  ])('should reject %j', (raw) => {
    expect(() => parseDraftKey(raw)).toThrow()
  })

  it('should accept ids at the length limit', () => {
    const longId = 'f'.repeat(MAX_ID_LENGTH)
    expect(parseDraftKey({ flowId: longId, draftId: 'd' }).flowId).toBe(longId)
  })
})

describe('createSaveInputParser', () => {
  const parse = createSaveInputParser(1000)

  it('should return key and snapshot', () => {
    expect(parse({ flowId: 'f1', draftId: 'd1', snapshot })).toEqual({
      flowId: 'f1',
      draftId: 'd1',
      snapshot,
    })
  })

  it('should reject a missing or malformed snapshot', () => {
    expect(() => parse({ flowId: 'f1', draftId: 'd1' })).toThrow('snapshot')
    expect(() =>
      parse({ flowId: 'f1', draftId: 'd1', snapshot: { ...snapshot, step: 1 } })
    ).toThrow('snapshot')
  })

  it('should reject drafts over the limit', () => {
    const large = { ...snapshot, values: { notes: 'x'.repeat(2000) } }
    expect(() =>
      parse({ flowId: 'f1', draftId: 'd1', snapshot: large })
    ).toThrow('limit is 1000')
  })

  it('should measure size in bytes, not characters', () => {
    const tight = createSaveInputParser(80)
    const emoji = { ...snapshot, values: { note: '😀'.repeat(8) } }
    expect(() =>
      tight({ flowId: 'f1', draftId: 'd1', snapshot: emoji })
    ).toThrow('limit is 80')
  })
})
