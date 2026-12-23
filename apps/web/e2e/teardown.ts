import { execSync } from 'node:child_process'

export default function teardown() {
  execSync('docker compose -f ../../infra/compose.e2e.yaml down -t 1', { stdio: 'ignore' })
}
