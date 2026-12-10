import { describe, it, expect, expectTypeOf } from 'vitest'
import { TRPCClientError } from '@trpc/client'
import { createFormFlow } from '@epochflow/core'
import type { DraftSnapshot, MutateTarget } from '@epochflow/core'
import { trpcDraftStorage } from './trpcDraftStorage'
import { createTestServer, OnboardingSchema } from './test/testServer'
import type { z } from 'zod'

const snapshot: DraftSnapshot = {
  version: 1,
  step: 'team',
  values: { workspaceName: 'Acme', urlSlug: 'acme' },
  updatedAt: 1000,
}

const key = { flowId: 'onboarding', draftId: 'default' }

async function expectTrpcError(
  promise: Promise<unknown>,
  code: string
): Promise<void> {
  const error: unknown = await promise.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(TRPCClientError)
  if (error instanceof TRPCClientError) {
    expect(error.data?.code).toBe(code)
  }
}

describe('createDraftRouter', () => {
  it('should return null when there is no draft', async () => {
    const client = createTestServer().createClient('ada')
    await expect(client.drafts.load.query(key)).resolves.toBeNull()
  })

  it('should save, load and clear a draft', async () => {
    const client = createTestServer().createClient('ada')

    await expect(
      client.drafts.save.mutate({ ...key, snapshot })
    ).resolves.toEqual({ saved: true, updatedAt: 1000 })
    await expect(client.drafts.load.query(key)).resolves.toEqual(snapshot)

    await client.drafts.clear.mutate(key)
    await expect(client.drafts.load.query(key)).resolves.toBeNull()
  })

  it('should keep drafts separate per user, flow and draft id', async () => {
    const server = createTestServer()
    await server.createClient('ada').drafts.save.mutate({ ...key, snapshot })

    const grace = server.createClient('grace')
    await expect(grace.drafts.load.query(key)).resolves.toBeNull()
    const ada = server.createClient('ada')
    await expect(
      ada.drafts.load.query({ ...key, flowId: 'billing' })
    ).resolves.toBeNull()
    await expect(
      ada.drafts.load.query({ ...key, draftId: 'second' })
    ).resolves.toBeNull()
  })

  it('should keep the newer draft when an older one arrives late', async () => {
    const server = createTestServer()
    const client = server.createClient('ada')
    await client.drafts.save.mutate({ ...key, snapshot })

    const stale = { ...snapshot, step: 'workspace', updatedAt: 500 }
    await expect(
      client.drafts.save.mutate({ ...key, snapshot: stale })
    ).resolves.toEqual({ saved: false, updatedAt: 1000 })
    await expect(client.drafts.load.query(key)).resolves.toEqual(snapshot)
  })

  it('should reject requests without a signed-in user', async () => {
    const client = createTestServer().createClient(null)
    await expectTrpcError(client.drafts.load.query(key), 'UNAUTHORIZED')
  })

  it('should reject malformed input', async () => {
    const server = createTestServer()
    const client = server.createClient('ada')
    await expectTrpcError(
      client.drafts.load.query({ flowId: '', draftId: 'default' }),
      'BAD_REQUEST'
    )

    const response = await server.sendRaw('ada', 'drafts.save', {
      ...key,
      snapshot: { ...snapshot, values: [] },
    })
    expect(response.status).toBe(400)
    expect(server.store.size()).toBe(0)
  })

  it('should reject drafts over the size limit', async () => {
    const client = createTestServer(200).createClient('ada')
    const large = { ...snapshot, values: { notes: 'x'.repeat(500) } }
    await expectTrpcError(
      client.drafts.save.mutate({ ...key, snapshot: large }),
      'BAD_REQUEST'
    )
  })

  it('should accept partial and invalid values', async () => {
    const client = createTestServer().createClient('ada')
    const partial = { ...snapshot, values: { teamSize: 'not an option' } }
    await expect(
      client.drafts.save.mutate({ ...key, snapshot: partial })
    ).resolves.toEqual({ saved: true, updatedAt: 1000 })
  })
})

describe('createFormFlow with tRPC', () => {
  function createOnboardingFlow(
    client: ReturnType<ReturnType<typeof createTestServer>['createClient']>
  ) {
    return createFormFlow({
      schema: OnboardingSchema,
      steps: {
        workspace: ['workspaceName', 'urlSlug'],
        team: ['teamSize'],
        review: [],
      },
      drafts: {
        storage: trpcDraftStorage(client.drafts, { flowId: 'onboarding' }),
      },
      submitTo: client.workspace.create,
    })
  }

  it('should resume a draft on a second device', async () => {
    const server = createTestServer()
    const laptop = createOnboardingFlow(server.createClient('ada'))
    await laptop.hydrate()
    laptop.setValues({ workspaceName: 'Acme', urlSlug: 'acme' })
    await laptop.next()
    await laptop.flushDraft()

    const phone = createOnboardingFlow(server.createClient('ada'))
    await phone.hydrate()

    expect(phone.store.getState().currentStep).toBe('team')
    expect(phone.store.getState().values).toEqual({
      workspaceName: 'Acme',
      urlSlug: 'acme',
    })
  })

  it('should submit through the tRPC mutation and clear the draft', async () => {
    const server = createTestServer()
    const flow = createOnboardingFlow(server.createClient('ada'))
    await flow.hydrate()
    flow.setValues({ workspaceName: 'Acme', urlSlug: 'acme', teamSize: '1-5' })
    await flow.flushDraft()
    expect(server.store.size()).toBe(1)

    const data = await flow.submit()

    expect(data).toEqual({ id: 1, slug: 'acme' })
    expectTypeOf(data).toEqualTypeOf<{ id: number; slug: string } | null>()
    expect(server.createdWorkspaces).toHaveLength(1)
    expect(server.store.size()).toBe(0)
  })

  it('should only accept procedures whose input fits the schema output', () => {
    const client = createTestServer().createClient('ada')
    type Onboarding = z.infer<typeof OnboardingSchema>

    expectTypeOf(client.workspace.create).toMatchTypeOf<
      MutateTarget<Onboarding, unknown>
    >()
    expectTypeOf(client.workspace.create).not.toMatchTypeOf<
      MutateTarget<{ workspaceName: string }, unknown>
    >()
  })
})
