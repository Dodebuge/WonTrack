import { defineConfig, devices } from '@playwright/test'

// 개발 서버와 함께 띄워도 겹치지 않게 포트와 DB 를 따로 씁니다.
const API_PORT = 18080
const WEB_PORT = 15173
const OUT_DIR = 'node_modules/.e2e-dist'
const COMPOSE = 'docker compose -f ../../infra/compose.e2e.yaml'

export default defineConfig({
  testDir: 'e2e',
  timeout: 20_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'line',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    locale: 'ko-KR',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: 'auth.setup.ts' },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/user.json' },
      dependencies: ['setup'],
      testIgnore: 'phone.spec.ts',
    },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], storageState: 'e2e/.auth/user.json' },
      dependencies: ['setup'],
      testMatch: 'phone.spec.ts',
    },
  ],
  webServer: [
    {
      command: `${COMPOSE} up -d --wait && cd ../core-api && ./gradlew bootRun`,
      url: `http://localhost:${API_PORT}/health`,
      timeout: 180_000,
      env: {
        SERVER_PORT: String(API_PORT),
        CORE_DB_URL: 'jdbc:postgresql://localhost:55433/mytrack',
      },
    },
    {
      // 배포와 같은 빌드 결과로 시험합니다. 개발 서버를 켜 둔 채로도 돌릴 수 있습니다.
      command: `npx vite build --outDir ${OUT_DIR} && npx vite preview --outDir ${OUT_DIR} --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      env: { CORE_API_URL: `http://localhost:${API_PORT}` },
    },
  ],
  globalTeardown: './e2e/teardown.ts',
})
