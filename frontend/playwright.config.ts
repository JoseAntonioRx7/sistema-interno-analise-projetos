import { defineConfig, devices } from '@playwright/test'

const API = 'http://127.0.0.1:8001'
const WEB = 'http://localhost:5174'

/** Sobe servidores próprios, com um banco de teste recriado a cada execução. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: WEB, locale: 'pt-BR', trace: 'retain-on-failure' },
  projects: [
    { name: 'computador', use: devices['Desktop Chrome'] },
    { name: 'celular', use: devices['Pixel 7'] },
  ],
  webServer: [
    {
      command: 'uv run manage.py testserver tests/fixtures/e2e.json --addrport 8001 --noinput',
      cwd: '../backend',
      env: { DJANGO_SETTINGS_MODULE: 'config.settings.test', POSTGRES_DB: 'e2e' },
      url: `${API}/api/v1/health`,
    },
    { command: 'npm run dev -- --port 5174', env: { API_URL: API }, url: WEB },
  ],
})
