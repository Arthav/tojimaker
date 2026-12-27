import { defineConfig } from '@playwright/test'

const port = 4193
const baseURL = 'http://127.0.0.1:' + port
export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 5500 },
  use: {
    baseURL,
    headless: true,
    channel: process.env.PW_BROWSER || 'chrome',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    launchOptions: { args: ['--mute-audio'] },
    reducedMotion: 'reduce',
  },
  globalSetup: './tests/preview.ts',
})
