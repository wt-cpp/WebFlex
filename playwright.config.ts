import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests', testMatch: '**/*.spec.ts',
  timeout: 45000,
  workers: 2,
  use: {
    channel: 'chrome',
    baseURL: 'http://127.0.0.1:4198',
    viewport: {width: 1366, height: 768},
    reducedMotion: 'reduce',
    launchOptions: {args: ['--mute-audio']},
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4198 --strictPort',
    url: 'http://127.0.0.1:4198',
  },
})
