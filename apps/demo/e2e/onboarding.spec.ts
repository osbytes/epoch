import { test, expect } from '@playwright/test'
import {
  completeTeamStep,
  completeWorkspaceStep,
  createDemoUser,
  openWizard,
} from './helpers'

test.describe('SaaS Onboarding Wizard', () => {
  test.beforeEach(async ({ page }) => {
    await openWizard(page, createDemoUser())
  })

  test('should render the first step', async ({ page }) => {
    await expect(page.getByTestId('workspace-name-input')).toBeVisible()
    await expect(page.getByTestId('url-slug-input')).toBeVisible()
  })

  test('should show validation errors when clicking next with empty fields', async ({
    page,
  }) => {
    await page.getByTestId('next-button').click()

    await expect(page.getByTestId('workspace-name-error')).toBeVisible()
    await expect(page.getByTestId('url-slug-error')).toBeVisible()
  })

  test('should check the URL slug on the server', async ({ page }) => {
    await page.getByTestId('workspace-name-input').fill('Admin Corp')
    await page.getByTestId('url-slug-input').fill('admin')
    await page.getByTestId('next-button').click()

    await expect(page.getByTestId('url-slug-error')).toHaveText(
      'That URL is already taken'
    )
    await expect(page.getByTestId('workspace-name-input')).toBeVisible()
  })

  test('should navigate through all steps and submit successfully', async ({
    page,
  }) => {
    await completeWorkspaceStep(page)
    await completeTeamStep(page)

    // Invite
    await expect(page.getByTestId('teammate-email-input-0')).toBeVisible()
    await page
      .getByTestId('teammate-email-input-0')
      .fill('teammate@example.com')
    await page.getByTestId('next-button').click()

    // Review
    await expect(page.getByTestId('submit-button')).toBeVisible()
    await expect(page.getByText('Acme Inc')).toBeVisible()
    await expect(page.getByText('app.com/acme-inc')).toBeVisible()
    await expect(page.getByText('6-20')).toBeVisible()
    await expect(page.getByText('Software Development')).toBeVisible()
    await expect(page.getByText('teammate@example.com')).toBeVisible()

    // Submit through the tRPC mutation
    await page.getByTestId('submit-button').click()
    await expect(page.getByTestId('submit-button')).toBeDisabled()
    await expect(page.getByText('Creating workspace...')).toBeVisible()

    await expect(page.getByText('Workspace created!')).toBeVisible()
    await expect(page.getByText(/ws_[a-z0-9]+/)).toBeVisible()

    // Start over clears the form without a page reload
    await page.getByTestId('reset-button').click()
    await expect(page.getByTestId('workspace-name-input')).toHaveValue('')
  })

  test('should navigate back to previous steps', async ({ page }) => {
    await completeWorkspaceStep(page)
    await completeTeamStep(page)
    await expect(page.getByTestId('teammate-email-input-0')).toBeVisible()

    await page.getByTestId('back-button').click()
    await expect(page.getByTestId('team-size-select')).toHaveValue('6-20')

    await page.getByTestId('back-button').click()
    await expect(page.getByTestId('workspace-name-input')).toHaveValue(
      'Acme Inc'
    )
  })

  test('should skip the invite step for teams of 1-5', async ({ page }) => {
    await completeWorkspaceStep(page, 'Solo Workspace', 'solo')
    await expect(page.getByTestId('step-indicator-invite')).toBeVisible()

    await completeTeamStep(page, '1-5', 'Other')

    // Straight to review; the invite step is gone from the indicator
    await expect(page.getByTestId('submit-button')).toBeVisible()
    await expect(page.getByTestId('step-indicator-invite')).toHaveCount(0)
    await expect(page.getByText('No teammates invited yet')).toBeVisible()

    // Back skips it too
    await page.getByTestId('back-button').click()
    await expect(page.getByTestId('team-size-select')).toHaveValue('1-5')
  })

  test('should not let the step indicator skip unfinished steps', async ({
    page,
  }) => {
    await page.getByTestId('step-indicator-review').click()

    await expect(page.getByTestId('workspace-name-error')).toBeVisible()
    await expect(page.getByTestId('submit-button')).toHaveCount(0)

    await page.getByTestId('workspace-name-input').fill('Acme Inc')
    await page.getByTestId('url-slug-input').fill('acme-inc')
    await page.getByTestId('step-indicator-team').click()

    await expect(page.getByTestId('team-size-select')).toBeVisible()
  })

  test('should be responsive on mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })

    await expect(page.getByTestId('workspace-name-input')).toBeVisible()
    await expect(page.getByTestId('url-slug-input')).toBeVisible()
    await expect(page.getByTestId('step-indicator-review')).toBeInViewport()
  })
})
