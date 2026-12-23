import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// 배포 환경의 Caddy 와 같은 경로 규칙을 개발 서버에서 흉내 냅니다.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': process.env.CORE_API_URL ?? 'http://localhost:8080',
      '/stats': 'http://localhost:8082',
    },
  },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
})
