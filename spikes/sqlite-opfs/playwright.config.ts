import { defineConfig } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const chromePaths = [
  `${process.env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env['PROGRAMFILES(X86)']}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
]
const useLocalChrome = !process.env.CI && chromePaths.some((p) => fs.existsSync(p))

export default defineConfig({
  testDir: root,
  testMatch: 'spike.spec.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 120000,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:8901',
    channel: useLocalChrome ? 'chrome' : undefined,
  },
  webServer: [
    {
      command: 'npx vite --config vite.config.ts --port 8901 --strictPort --host 127.0.0.1 --bypass-lock',
      url: 'http://127.0.0.1:8901/',
      reuseExistingServer: false,
      timeout: 120000,
      env: { ...(process.env as Record<string, string>), SPIKE_NO_ISO: '' },
    },
    {
      command: 'npx vite --config vite.config.ts --port 8902 --strictPort --host 127.0.0.1 --bypass-lock',
      url: 'http://127.0.0.1:8902/',
      reuseExistingServer: false,
      timeout: 120000,
      env: { ...(process.env as Record<string, string>), SPIKE_NO_ISO: '1' },
    },
  ],
})
