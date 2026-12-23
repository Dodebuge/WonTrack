import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createSession } from './session'

const json = (status: number, body: unknown, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
const token = (accessToken: string) => json(200, { accessToken, tokenType: 'Bearer', expiresIn: 900 })
const problem = (status: number, headers = {}) =>
  json(status, { title: 'x', status, detail: '안내', instance: '/' }, headers)

const server = vi.fn<(request: Request) => Promise<Response>>()
const calls = (path: string) =>
  server.mock.calls.map(([request]) => request).filter((request) => request.url.endsWith(path))
const get = () => new Request(`${window.location.origin}/api/v1/projects`)

/** 유효한 토큰만 받는 서버. */
function serverAccepting(valid: () => string, refresh: () => Response | Promise<Response>) {
  server.mockImplementation(async (request) => {
    if (request.url.endsWith('/auth/login')) return token('old')
    if (request.url.endsWith('/auth/refresh')) return refresh()
    if (request.url.endsWith('/auth/logout')) return new Response(null, { status: 204 })
    return request.headers.get('Authorization') === `Bearer ${valid()}`
      ? json(200, { body: await request.text() })
      : problem(401)
  })
}

beforeEach(() => vi.stubGlobal('fetch', server))
afterEach(() => {
  server.mockReset()
  vi.unstubAllGlobals()
})

test('쿠키가 있으면 이어서 로그인하고 없으면 로그아웃 상태가 된다', async () => {
  const session = createSession()
  serverAccepting(() => 'new', () => token('new'))
  await session.restore()
  expect(session.getStatus()).toBe('signedIn')

  serverAccepting(() => 'new', () => problem(401))
  await session.restore()
  expect(session.getStatus()).toBe('signedOut')
})

test('서버에 닿지 못하면 로그아웃된 것으로 보지 않는다', async () => {
  const session = createSession()
  server.mockRejectedValue(new TypeError('network'))
  await session.restore()
  expect(session.getStatus()).toBe('unreachable')

  server.mockResolvedValue(new Response('', { status: 502 }))
  await session.restore()
  expect(session.getStatus()).toBe('unreachable')
})

test('토큰이 만료되면 한 번만 갱신하고 본문까지 그대로 다시 보낸다', async () => {
  const session = createSession()
  serverAccepting(() => 'new', () => token('new'))
  await session.signIn('a', 'b')

  const post = () =>
    session.fetch(
      new Request(`${window.location.origin}/api/v1/projects`, { method: 'POST', body: '{"key":"A"}' }),
    )
  const responses = await Promise.all([post(), post(), session.fetch(get())])

  expect(responses.map((response) => response.status)).toEqual([200, 200, 200])
  expect(await responses[0].json()).toEqual({ body: '{"key":"A"}' })
  expect(calls('/auth/refresh')).toHaveLength(1)
})

test('갱신해도 401 이면 다시 반복하지 않는다', async () => {
  const session = createSession()
  serverAccepting(() => 'never', () => token('new'))
  await session.signIn('a', 'b')

  expect((await session.fetch(get())).status).toBe(401)
  expect(calls('/api/v1/projects')).toHaveLength(2)
})

test('갱신이 거절되면 로그아웃 상태가 되고, 서버 오류면 로그인을 유지한다', async () => {
  const session = createSession()
  serverAccepting(() => 'new', () => problem(500))
  await session.signIn('a', 'b')
  await session.fetch(get())
  expect(session.getStatus()).toBe('signedIn')

  serverAccepting(() => 'new', () => problem(401))
  await session.fetch(get())
  expect(session.getStatus()).toBe('signedOut')
})

test('갱신하는 중에 로그아웃해도 다시 로그인되지 않는다', async () => {
  const session = createSession()
  let finishRefresh: (response: Response) => void = () => {}
  serverAccepting(() => 'new', () => new Promise((resolve) => (finishRefresh = resolve)))
  await session.signIn('a', 'b')

  const pending = session.fetch(get())
  await vi.waitFor(() => expect(calls('/auth/refresh')).toHaveLength(1))
  const signingOut = session.signOut()
  finishRefresh(token('new'))

  expect(await signingOut).toBe(true)
  await pending
  expect(session.getStatus()).toBe('signedOut')
})

test('로그아웃 요청이 실패하면 로그인을 유지한다', async () => {
  const session = createSession()
  serverAccepting(() => 'old', () => token('new'))
  await session.signIn('a', 'b')
  server.mockRejectedValue(new TypeError('network'))

  expect(await session.signOut()).toBe(false)
  expect(session.getStatus()).toBe('signedIn')
})

test('로그인 실패는 서버가 준 이유와 기다릴 시간을 알려준다', async () => {
  const session = createSession()
  server.mockResolvedValueOnce(problem(401))
  expect(await session.signIn('a', 'b')).toEqual({ ok: false, message: '안내', retryAfterSeconds: undefined })
  server.mockResolvedValueOnce(problem(429, { 'Retry-After': '42' }))
  expect(await session.signIn('a', 'b')).toEqual({ ok: false, message: '안내', retryAfterSeconds: 42 })
  server.mockRejectedValueOnce(new TypeError('network'))
  expect(await session.signIn('a', 'b')).toMatchObject({ ok: false, message: expect.stringContaining('연결') })
})
