import { defineConfig, devices } from '@playwright/test'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const PORT = 8123
const root = resolve(import.meta.dirname, '..')
const localPython = ['Scripts/python.exe', 'bin/python']
  .map((bin) => resolve(root, 'backend/.venv', bin))
  .find((candidate) => existsSync(candidate))
const python = process.env.PYTHON ?? localPython ?? 'python'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `"${python}" -m uvicorn app.main:app --host 127.0.0.1 --port ${PORT}`,
    cwd: '../backend',
    url: `http://127.0.0.1:${PORT}/api/v1/health`,
    // A fresh database and no model key: the browser test exercises limited mode offline.
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      APP_ENV: 'development',
      DATABASE_URL: 'sqlite+aiosqlite:///./briefready-e2e.db',
      GROQ_API_KEY: '',
    },
  },
})
