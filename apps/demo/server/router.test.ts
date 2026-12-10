import { describe, it, expect, vi, afterEach } from 'vitest'
import { TRPCError } from '@trpc/server'
import type { OnboardingData } from '../src/schema'
import { appRouter, readDemoUser, TAKEN_SLUGS } from './router'

const workspace: OnboardingData = {
  workspaceName: 'Acme Inc',
  urlSlug: 'acme-inc',
  teamSize: '6-20',
  useCase: 'Marketing',
}

async function expectTrpcCode(
  promise: Promise<unknown>,
  code: string
): Promise<void> {
  const error: unknown = await promise.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(TRPCError)
  if (error instanceof TRPCError) expect(error.code).toBe(code)
}

describe('readDemoUser', () => {
  it('should accept a well-formed id', () => {
    expect(readDemoUser('user-1234-abcd')).toBe('user-1234-abcd')
  })

  it.each([
    undefined,
    '',
    'has space',
    'semi;colon',
    'x'.repeat(65),
    ['a', 'b'],
  ])('should reject %j', (header) => {
    expect(readDemoUser(header)).toBeNull()
  })
})

describe('appRouter', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should refuse requests without a demo user', async () => {
    const caller = appRouter.createCaller({ userId: null })
    await expectTrpcCode(
      caller.drafts.load({ flowId: 'onboarding', draftId: 'default' }),
      'UNAUTHORIZED'
    )
  })

  it('should report taken and free slugs', async () => {
    const caller = appRouter.createCaller({ userId: 'ada' })
    const [takenSlug] = [...TAKEN_SLUGS]
    expect(takenSlug).toBeDefined()

    await expect(
      caller.workspace.isSlugAvailable({ slug: takenSlug ?? '' })
    ).resolves.toBe(false)
    await expect(
      caller.workspace.isSlugAvailable({ slug: 'fresh-slug' })
    ).resolves.toBe(true)
  })

  it('should create a workspace', async () => {
    vi.useFakeTimers()
    const caller = appRouter.createCaller({ userId: 'ada' })

    const pending = caller.workspace.create(workspace)
    await vi.advanceTimersByTimeAsync(1200)

    await expect(pending).resolves.toEqual({
      success: true,
      workspaceId: expect.stringMatching(/^ws_[a-z0-9]+$/),
    })
  })

  it('should refuse a taken slug on create', async () => {
    vi.useFakeTimers()
    const caller = appRouter.createCaller({ userId: 'ada' })

    const pending = caller.workspace.create({ ...workspace, urlSlug: 'admin' })
    const settled = pending.catch((caught: unknown) => caught)
    await vi.advanceTimersByTimeAsync(1200)

    const error: unknown = await settled
    expect(error).toBeInstanceOf(TRPCError)
    if (error instanceof TRPCError) expect(error.code).toBe('CONFLICT')
  })

  it('should reject invalid workspace input', async () => {
    const caller = appRouter.createCaller({ userId: 'ada' })
    await expectTrpcCode(
      caller.workspace.create({ ...workspace, urlSlug: 'Not A Slug' }),
      'BAD_REQUEST'
    )
  })

  it('should keep drafts per demo user', async () => {
    const key = { flowId: 'onboarding', draftId: 'default' }
    const snapshot = { version: 1, step: 'team', values: {}, updatedAt: 1 }
    await appRouter.createCaller({ userId: 'ada' }).drafts.save({
      ...key,
      snapshot,
    })

    await expect(
      appRouter.createCaller({ userId: 'grace' }).drafts.load(key)
    ).resolves.toBeNull()
    await expect(
      appRouter.createCaller({ userId: 'ada' }).drafts.load(key)
    ).resolves.toEqual(snapshot)
  })
})
