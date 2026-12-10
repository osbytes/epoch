import { describe, it, expect } from 'vitest'
import { shallowEqual } from './shallowEqual'

describe('shallowEqual', () => {
  it.each([
    [1, 1],
    ['text', 'text'],
    [null, null],
    [undefined, undefined],
    [Number.NaN, Number.NaN],
    [{}, {}],
    [
      { step: 'one', count: 2 },
      { count: 2, step: 'one' },
    ],
    [
      [1, 'two'],
      [1, 'two'],
    ],
  ])('should treat %j and %j as equal', (first, second) => {
    expect(shallowEqual(first, second)).toBe(true)
  })

  it.each([
    [1, 2],
    [null, {}],
    [{}, null],
    ['1', 1],
    [{ step: 'one' }, { step: 'two' }],
    [{ step: 'one' }, { step: 'one', extra: true }],
    [
      { step: 'one', extra: undefined },
      { step: 'one', other: undefined },
    ],
    [[1], [1, 2]],
    [[], {}],
  ])('should treat %j and %j as different', (first, second) => {
    expect(shallowEqual(first, second)).toBe(false)
  })

  it('should compare nested objects by reference only', () => {
    const shared = { name: 'Ada' }
    expect(shallowEqual({ person: shared }, { person: shared })).toBe(true)
    expect(
      shallowEqual({ person: { name: 'Ada' } }, { person: { name: 'Ada' } })
    ).toBe(false)
  })
})
