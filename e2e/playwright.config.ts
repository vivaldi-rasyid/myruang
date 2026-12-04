import { defineConfig } from '@playwright/test';

// E2E nyata: browser Chrome sistem → admin (Vite :5173) → backend (:3000) → Postgres. Server dinyalakan bila belum jalan.
export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  fullyParallel: false,
  reporter: [['list'], ['html', { open: 'never' }]],
  globalTeardown: './teardown.ts',
  use: { baseURL: 'http://localhost:5173', channel: (process.env.E2E_CHANNEL ?? 'chrome'), locale: 'id-ID', timezoneId: 'Asia/Jakarta', trace: 'retain-on-failure', screenshot: 'only-on-failure', acceptDownloads: true },
  webServer: [
    { command: 'npm --prefix ../backend run dev', url: 'http://localhost:3000/health', reuseExistingServer: true, timeout: 90_000 },
    { command: 'npm --prefix ../admin run dev -- --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 90_000 },
  ],
});
