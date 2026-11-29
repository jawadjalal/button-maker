import { defineConfig, devices } from '@playwright/test'

const parity = !!process.env.PARITY
const H = 'scripts/export-check'
const serve = (dir: string, port: number) => ({
  command: `python3 -m http.server ${port} --bind 127.0.0.1 --directory ${dir}`,
  url: `http://127.0.0.1:${port}`,
  reuseExistingServer: true,
})

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/results.json' }]],
  use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:4173', viewport: { width: 1440, height: 900 } },
  webServer: [
    { command: 'npx vite preview --port 4173 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:4173', reuseExistingServer: true },
    ...(parity
      ? [serve(`${H}/react-tailwind/dist`, 4174), serve(`${H}/react-css/dist`, 4175), serve(`${H}/shadcn/dist`, 4176), serve(`${H}/html-dist`, 4177)]
      : []),
  ],
  testIgnore: parity ? [] : ['**/parity.spec.ts'],
})
