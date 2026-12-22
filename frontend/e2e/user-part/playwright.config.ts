import { defineConfig } from '@playwright/test';
import path from 'node:path';

/**
 * Browser tests of the user part.
 *   cd frontend && npx playwright test -c e2e/user-part
 * They start their own server (port 8100, database E2E_DATABASE_URL) and website (port 4300).
 */
const frontend = path.resolve(__dirname, '../..');

export const PHONE = { width: 390, height: 844 };
export const COMPUTER = { width: 1440, height: 900 };

export default defineConfig({
  testDir: '.',
  outputDir: path.join(frontend, 'test-results'),
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: path.join(frontend, 'playwright-report') }],
  ],
  use: {
    baseURL: 'http://127.0.0.1:4300',
    locale: 'fr-FR',
    timezoneId: 'Africa/Casablanca',
    geolocation: { latitude: 30.4116, longitude: -9.564 }, // Hay Mohammadi, Agadir
    permissions: ['geolocation', 'microphone'],
    trace: 'retain-on-failure',
    launchOptions: {
      // A fake microphone, so the voice message can be recorded without a person.
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
  },
  projects: [
    {
      name: 'phone',
      use: {
        browserName: 'chromium',
        viewport: PHONE,
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: [
    {
      command: 'bash e2e/user-part/start-api.sh',
      cwd: frontend,
      url: 'http://127.0.0.1:8100/api/health',
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command:
        'npx ng serve --host 127.0.0.1 --port 4300 --proxy-config e2e/user-part/proxy.e2e.json',
      cwd: frontend,
      url: 'http://127.0.0.1:4300',
      timeout: 240_000,
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
