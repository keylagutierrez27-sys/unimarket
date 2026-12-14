import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/support/setup.ts',
  workers: 1,
  timeout: 45000,
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 900 } } },
    {
      name: 'mobile',
      use: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
    },
  ],
  use: { baseURL: 'http://127.0.0.1:5189', trace: 'retain-on-failure' },
  webServer: [
    {
      command:
        'npm run dev --workspace apps/api -- --ip 127.0.0.1 --port 8789 --persist-to .wrangler/e2e --var APP_ORIGIN:http://127.0.0.1:5189 --var APP_BASE_URL:http://127.0.0.1:5189 --var MAIL_MODE:test',
      url: 'http://127.0.0.1:8789',
      reuseExistingServer: false,
    },
    {
      command:
        'npm run dev --workspace apps/web -- --host 127.0.0.1 --port 5189 --strictPort --bypass-lock',
      url: 'http://127.0.0.1:5189',
      env: { API_PROXY_TARGET: 'http://127.0.0.1:8789' },
      reuseExistingServer: false,
    },
  ],
});
