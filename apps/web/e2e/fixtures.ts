import { type APIRequestContext, expect, type Locator, type Page, test as base } from '@playwright/test'

type State = { id: string; name: string }
export type Project = { id: string; key: string; name: string; states: State[] }
type Issue = { id: string; key: string; version: number }

/** 화면을 거치지 않고 준비할 데이터. 테스트마다 자기 프로젝트를 만들어 나란히 돌아도 섞이지 않습니다. */
export class Api {
  private readonly request: APIRequestContext
  private token = ''

  constructor(request: APIRequestContext) {
    this.request = request
  }

  async send<T>(method: string, path: string, data?: unknown): Promise<T> {
    if (!this.token) {
      const login = await this.request.post('/api/v1/auth/refresh')
      this.token = (await login.json()).accessToken
    }
    const response = await this.request.fetch(`/api/v1${path}`, {
      method,
      data,
      headers: { Authorization: `Bearer ${this.token}` },
    })
    expect(response.ok(), `${method} ${path}: ${response.status()} ${await response.text()}`).toBe(true)
    return response.json()
  }

  newProject(): Promise<Project> {
    const key = `E${Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0')}`
    return this.send('POST', '/projects', { key, name: `시험 ${key}`, color: '#0B4F8A' })
  }

  newIssue(project: Project, title: string, stateIndex = 0, rest: Record<string, unknown> = {}): Promise<Issue> {
    return this.send('POST', `/projects/${project.id}/issues`, {
      title,
      stateId: project.states[stateIndex].id,
      ...rest,
    })
  }
}

export const test = base.extend<{ api: Api; project: Project }>({
  api: ({ request }, provide) => provide(new Api(request)),
  project: async ({ api }, provide) => provide(await api.newProject()),
})

export const column = (page: Page, name: string) => page.getByRole('region', { name: new RegExp(`^${name}`) })
export const card = (scope: Page | Locator, title: string) => scope.getByRole('article', { name: title })
export const panel = (page: Page) => page.getByRole('complementary', { name: /^이슈/ })
export const toast = (page: Page, text: string | RegExp) => page.getByRole('status').getByText(text)

/** 사용자 시간대(Asia/Seoul)의 오늘에서 며칠 뒤 */
export const daysFromToday = (days: number) =>
  new Date(Date.now() + 9 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10)

export { expect }
