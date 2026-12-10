import { randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'

const DRAFT_KEY = { flowId: 'onboarding', draftId: 'default' }

/** A fresh demo user, so parallel tests never share a server draft. */
export function createDemoUser(): string {
  return `e2e-${randomUUID()}`
}

/** Opens the wizard as a demo user, the way a resume link would. */
export async function openWizard(page: Page, userId: string): Promise<void> {
  await page.goto(`/?user=${userId}`)
  await expect(page.getByTestId('draft-status')).toHaveAttribute(
    'data-status',
    'ready'
  )
}

function readProperty(value: unknown, key: string): unknown {
  return value !== null && typeof value === 'object'
    ? Reflect.get(value, key)
    : undefined
}

/** Reads the user's server draft through the tRPC API. */
export async function loadServerDraft(
  request: APIRequestContext,
  userId: string
): Promise<unknown> {
  const input = encodeURIComponent(JSON.stringify(DRAFT_KEY))
  const response = await request.get(`/trpc/drafts.load?input=${input}`, {
    headers: { 'x-demo-user': userId },
  })
  expect(response.ok()).toBe(true)
  const body: unknown = await response.json()
  return readProperty(readProperty(body, 'result'), 'data')
}

/** Reads one field of the user's server draft, or `undefined`. */
export async function readServerDraftField(
  request: APIRequestContext,
  userId: string,
  field: string
): Promise<unknown> {
  const draft = await loadServerDraft(request, userId)
  return readProperty(readProperty(draft, 'values'), field)
}

/** Stores a draft for the user directly, bypassing the app. */
export async function saveServerDraft(
  request: APIRequestContext,
  userId: string,
  snapshot: Record<string, unknown>
): Promise<void> {
  const response = await request.post('/trpc/drafts.save', {
    headers: { 'x-demo-user': userId },
    data: { ...DRAFT_KEY, snapshot },
  })
  expect(response.ok()).toBe(true)
}

/** Fills the workspace step and moves on. */
export async function completeWorkspaceStep(
  page: Page,
  name = 'Acme Inc',
  slug = 'acme-inc'
): Promise<void> {
  await page.getByTestId('workspace-name-input').fill(name)
  await page.getByTestId('url-slug-input').fill(slug)
  await page.getByTestId('next-button').click()
  await expect(page.getByTestId('team-size-select')).toBeVisible()
}

/** Fills the team step and moves on. */
export async function completeTeamStep(
  page: Page,
  teamSize = '6-20',
  useCase = 'Software Development'
): Promise<void> {
  await page.getByTestId('team-size-select').selectOption(teamSize)
  await page.getByTestId('use-case-select').selectOption(useCase)
  await page.getByTestId('next-button').click()
}
