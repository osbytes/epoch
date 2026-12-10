import { test, expect, devices } from '@playwright/test'
import {
  completeTeamStep,
  completeWorkspaceStep,
  createDemoUser,
  loadServerDraft,
  openWizard,
  readServerDraftField,
  saveServerDraft,
} from './helpers'

test.describe('Server drafts', () => {
  test('should restore values and the current step after a refresh', async ({
    page,
    request,
  }) => {
    const userId = createDemoUser()
    await openWizard(page, userId)
    await completeWorkspaceStep(page, 'Persisted Workspace', 'persisted')
    await page.getByTestId('team-size-select').selectOption('21-50')
    await page.getByTestId('use-case-select').selectOption('Marketing')
    await expect
      .poll(() => readServerDraftField(request, userId, 'useCase'))
      .toBe('Marketing')

    await page.reload()
    await expect(page.getByTestId('draft-banner')).toBeVisible()
    await page.getByTestId('restore-draft-button').click()

    // Back on the step they were on, with its values
    await expect(page.getByTestId('team-size-select')).toHaveValue('21-50')
    await expect(page.getByTestId('use-case-select')).toHaveValue('Marketing')
    await expect(page.getByTestId('draft-banner')).toHaveCount(0)

    // Earlier steps are restored too
    await page.getByTestId('back-button').click()
    await expect(page.getByTestId('workspace-name-input')).toHaveValue(
      'Persisted Workspace'
    )
    await expect(page.getByTestId('url-slug-input')).toHaveValue('persisted')
  })

  test('should delete the draft when the user dismisses it', async ({
    page,
    request,
  }) => {
    const userId = createDemoUser()
    await openWizard(page, userId)
    await page.getByTestId('workspace-name-input').fill('Throwaway')
    await expect
      .poll(() => readServerDraftField(request, userId, 'workspaceName'))
      .toBe('Throwaway')

    await page.reload()
    await page.getByTestId('dismiss-draft-button').click()

    await expect(page.getByTestId('draft-banner')).toHaveCount(0)
    await expect(page.getByTestId('workspace-name-input')).toHaveValue('')
    await expect.poll(() => loadServerDraft(request, userId)).toBeNull()
  })

  test('should discard a draft saved by an older version of the form', async ({
    page,
    request,
  }) => {
    const userId = createDemoUser()
    await saveServerDraft(request, userId, {
      version: 0,
      step: 'team',
      values: { workspaceName: 'From an old release' },
      updatedAt: Date.now(),
    })

    await openWizard(page, userId)

    await expect(page.getByTestId('draft-banner')).toHaveCount(0)
    await expect(page.getByTestId('workspace-name-input')).toHaveValue('')
    await expect.poll(() => loadServerDraft(request, userId)).toBeNull()
  })

  test('should clear the draft after a successful submit', async ({
    page,
    request,
  }) => {
    const userId = createDemoUser()
    await openWizard(page, userId)
    await completeWorkspaceStep(page, 'Shipped', 'shipped')
    await completeTeamStep(page, '1-5', 'Other')
    await expect
      .poll(() => readServerDraftField(request, userId, 'teamSize'))
      .toBe('1-5')

    await page.getByTestId('submit-button').click()
    await expect(page.getByText('Workspace created!')).toBeVisible()

    await expect.poll(() => loadServerDraft(request, userId)).toBeNull()
    await page.reload()
    await expect(page.getByTestId('draft-status')).toHaveAttribute(
      'data-status',
      'ready'
    )
    await expect(page.getByTestId('draft-banner')).toHaveCount(0)
  })

  test('should resume on another device', async ({
    browser,
    baseURL,
    request,
  }) => {
    const userId = createDemoUser()
    const laptop = await browser.newContext({ baseURL })
    const phone = await browser.newContext({ ...devices['Pixel 5'], baseURL })

    try {
      // Start on the laptop and get to the invite step
      const laptopPage = await laptop.newPage()
      await openWizard(laptopPage, userId)
      await completeWorkspaceStep(laptopPage, 'Two Devices', 'two-devices')
      await completeTeamStep(laptopPage, '6-20', 'Design & Creative')
      await expect(
        laptopPage.getByTestId('teammate-email-input-0')
      ).toBeVisible()
      await expect
        .poll(async () => {
          const draft = await loadServerDraft(request, userId)
          return draft !== null && typeof draft === 'object'
            ? Reflect.get(draft, 'step')
            : null
        })
        .toBe('invite')

      // Pick it up on the phone, which has never seen this form
      const phonePage = await phone.newPage()
      await openWizard(phonePage, userId)
      await expect(phonePage.getByTestId('draft-banner')).toBeVisible()
      await phonePage.getByTestId('restore-draft-button').click()

      await expect(
        phonePage.getByTestId('teammate-email-input-0')
      ).toBeVisible()
      await phonePage.getByTestId('back-button').click()
      await expect(phonePage.getByTestId('team-size-select')).toHaveValue(
        '6-20'
      )
      await expect(phonePage.getByTestId('use-case-select')).toHaveValue(
        'Design & Creative'
      )
    } finally {
      await laptop.close()
      await phone.close()
    }
  })
})
