import { describe, it, expect } from 'vitest'
import { z } from 'zod'
import { z as zod3 } from 'zod/v3'
import { formatIssues, standardSchemaAdapter } from './standardSchemaAdapter'
import type { StandardSchemaV1 } from './standardSchema'

const PersonSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  age: z.number().min(18, 'Must be an adult'),
  emails: z.array(z.string().email('Invalid email')).optional(),
})

describe('standardSchemaAdapter', () => {
  describe('validateFields', () => {
    it('should return null when the given fields are valid', async () => {
      const adapter = standardSchemaAdapter(PersonSchema)
      const errors = await adapter.validateFields(['firstName'], {
        firstName: 'Ada',
      })
      expect(errors).toBeNull()
    })

    it('should return errors only for the given fields', async () => {
      const adapter = standardSchemaAdapter(PersonSchema)
      const errors = await adapter.validateFields(['firstName'], {
        firstName: '',
      })
      expect(errors).toEqual({ firstName: ['First name is required'] })
      expect(errors).not.toHaveProperty('age')
    })

    it('should include nested errors under a dotted path', async () => {
      const adapter = standardSchemaAdapter(PersonSchema)
      const errors = await adapter.validateFields(['emails'], {
        emails: ['ok@example.com', 'nope'],
      })
      expect(errors).toEqual({ 'emails.1': ['Invalid email'] })
    })

    it('should return null for an empty field list', async () => {
      const adapter = standardSchemaAdapter(PersonSchema)
      expect(await adapter.validateFields([], {})).toBeNull()
    })
  })

  describe('validateAll', () => {
    it('should return parsed data on success', async () => {
      const adapter = standardSchemaAdapter(PersonSchema)
      const result = await adapter.validateAll({ firstName: 'Ada', age: 36 })
      expect(result).toEqual({
        success: true,
        data: { firstName: 'Ada', age: 36 },
      })
    })

    it('should return every error on failure', async () => {
      const adapter = standardSchemaAdapter(PersonSchema)
      const result = await adapter.validateAll({ firstName: '', age: 3 })
      expect(result).toEqual({
        success: false,
        errors: {
          firstName: ['First name is required'],
          age: ['Must be an adult'],
        },
      })
    })

    it('should return transformed output', async () => {
      const TrimmedSchema = z.object({
        name: z.string().transform((value) => value.trim()),
      })
      const adapter = standardSchemaAdapter(TrimmedSchema)
      const result = await adapter.validateAll({ name: '  Ada  ' })
      expect(result).toEqual({ success: true, data: { name: 'Ada' } })
    })
  })

  describe('validator compatibility', () => {
    it('should work with Zod 3 schemas', async () => {
      const LegacySchema = zod3.object({
        firstName: zod3.string().min(1, 'Required'),
      })
      const adapter = standardSchemaAdapter(LegacySchema)
      expect(await adapter.validateFields(['firstName'], {})).toEqual({
        firstName: ['Required'],
      })
    })

    it('should support async validators', async () => {
      const asyncSchema: StandardSchemaV1<{ code?: string }, { code: string }> =
        {
          '~standard': {
            version: 1,
            vendor: 'test',
            validate: async (value) => {
              const code =
                typeof value === 'object' && value !== null && 'code' in value
                  ? value.code
                  : undefined
              if (typeof code === 'string') return { value: { code } }
              return {
                issues: [{ message: 'Code is required', path: ['code'] }],
              }
            },
          },
        }
      const adapter = standardSchemaAdapter(asyncSchema)
      expect(await adapter.validateFields(['code'], {})).toEqual({
        code: ['Code is required'],
      })
      expect(await adapter.validateAll({ code: 'abc' })).toEqual({
        success: true,
        data: { code: 'abc' },
      })
    })
  })
})

describe('formatIssues', () => {
  it('should group messages by path', () => {
    expect(
      formatIssues([
        { message: 'Too short', path: ['name'] },
        { message: 'Must start with a letter', path: ['name'] },
      ])
    ).toEqual({ name: ['Too short', 'Must start with a letter'] })
  })

  it('should unwrap path segment objects', () => {
    expect(
      formatIssues([
        { message: 'Invalid', path: [{ key: 'items' }, { key: 0 }] },
      ])
    ).toEqual({ 'items.0': ['Invalid'] })
  })

  it('should put issues without a path under _form', () => {
    expect(formatIssues([{ message: 'Passwords must match' }])).toEqual({
      _form: ['Passwords must match'],
    })
  })

  it('should return an empty object for no issues', () => {
    expect(formatIssues([])).toEqual({})
  })
})
