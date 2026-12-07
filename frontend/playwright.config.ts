import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5420', ...devices['Desktop Chrome'] },
  webServer: [
    {
      command: 'pnpm --dir ../backend start:prod',
      url: 'http://127.0.0.1:5300',
      env: { PORT: '5300' },
      timeout: 30000,
    },
    {
      command: 'pnpm exec ng serve --host 127.0.0.1 --port 5420 --proxy-config e2e/proxy.conf.json',
      url: 'http://127.0.0.1:5420',
      timeout: 60000,
    },
  ],
});
