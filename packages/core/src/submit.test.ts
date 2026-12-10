import { describe, it, expect, vi } from 'vitest'
import { resolveSubmitHandler } from './submit'
import type { MutateTarget } from './submit'

/**
 * Mimics a tRPC client procedure: every property, including `mutateAsync`,
 * reads as a function that records which method was called.
 */
function createProcedureProxy(calls: string[]): MutateTarget<string, string> {
  const target: MutateTarget<string, string> = {
    mutate: async () => 'unused',
  }
  return new Proxy(target, {
    get: (_target, property) => async (input: unknown) => {
      calls.push(`${String(property)}(${String(input)})`)
      return `called ${String(property)}`
    },
  })
}

describe('resolveSubmitHandler', () => {
  it('should return null when nothing is configured', () => {
    expect(resolveSubmitHandler({})).toBeNull()
  })

  it('should return the mutation function as is', () => {
    const mutation = async (input: string): Promise<string> => input
    expect(resolveSubmitHandler({ mutation })).toBe(mutation)
  })

  it('should call mutate on a tRPC-style proxy even though mutateAsync reads as a function', async () => {
    const calls: string[] = []
    const procedure = createProcedureProxy(calls)
    expect(typeof Reflect.get(procedure, 'mutateAsync')).toBe('function')

    const handler = resolveSubmitHandler({ submitTo: procedure })

    await expect(handler?.('payload')).resolves.toBe('called mutate')
    expect(calls).toEqual(['mutate(payload)'])
  })

  it('should call mutateAsync when the target owns it', async () => {
    const target = {
      mutate: vi.fn(),
      mutateAsync: vi.fn(async (input: number) => input * 2),
    }

    const handler = resolveSubmitHandler({ submitTo: target })

    await expect(handler?.(21)).resolves.toBe(42)
    expect(target.mutate).not.toHaveBeenCalled()
  })

  it('should throw when both are configured', () => {
    expect(() =>
      resolveSubmitHandler({
        mutation: async () => 1,
        submitTo: { mutate: async () => 1 },
      })
    ).toThrow('not both')
  })
})
