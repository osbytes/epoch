import { defineConfig, devices } from '@playwright/test'

// Set PLAYWRIGHT_CHANNEL=chrome or msedge to run against an installed
// browser instead of the one `playwright install` downloads.
const browserChannel = process.env['PLAYWRIGHT_CHANNEL']
const channelOption = browserChannel ? { channel: browserChannel } : {}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  workers: process.env['CI'] ? 1 : undefined,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], ...channelOption },
    },
    {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 5'], ...channelOption },
    },
  ],
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env['CI'],
  },
})
