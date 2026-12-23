import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { components } from '../api/schema'
import { session } from '../api/session'
import { App } from './App'
import { createQueryClient } from './queryClient'

type Project = components['schemas']['ProjectResponse']

const project = (key: string, name: string, openIssueCount: number, archived = false): Project => ({
  id: key,
  key,
  name,
  description: null,
  color: '#0B4F8A',
  archivedAt: archived ? '2026-12-01T00:00:00Z' : null,
  issueCount: openIssueCount,
  openIssueCount,
  states: [],
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  version: 1,
})

let hasCookie = false
let loginFailure: Response | null = null
const requested: string[] = []

async function server(request: Request): Promise<Response> {
  const { pathname, search } = new URL(request.url)
  requested.push(pathname + search)
  const signedIn = () => {
    hasCookie = true
    return Response.json({ accessToken: 't', tokenType: 'Bearer', expiresIn: 900 })
  }
  const denied = () =>
    Response.json({ title: 'x', status: 401, detail: '이메일 또는 비밀번호가 올바르지 않습니다.', instance: '/' }, { status: 401 })
  switch (pathname) {
    case '/api/v1/auth/refresh':
      return hasCookie ? signedIn() : denied()
    case '/api/v1/auth/login': {
      if (loginFailure) return loginFailure
      return (await request.json()).password === 'right' ? signedIn() : denied()
    }
    case '/api/v1/auth/logout':
      hasCookie = false
      return new Response(null, { status: 204 })
    case '/api/v1/projects':
      return Response.json({
        items: search.includes('archived=true')
          ? [project('OLD', '옛날 프로젝트', 0, true)]
          : [project('BLOG', '블로그 리뉴얼', 3), project('MOVE', '이사 준비', 1)],
      })
  }
  return new Response(null, { status: 404 })
}

function Address() {
  const { pathname, search } = useLocation()
  return <output data-testid="address">{pathname + search}</output>
}

async function open(path: string) {
  await session.restore()
  render(
    <MemoryRouter initialEntries={[path]}>
      <App queryClient={createQueryClient()} />
      <Address />
    </MemoryRouter>,
  )
}
const address = () => screen.getByTestId('address').textContent

async function signIn(password: string) {
  await userEvent.type(await screen.findByLabelText('이메일'), 'me@mytrack.local')
  await userEvent.type(screen.getByLabelText('비밀번호'), password)
  await userEvent.click(screen.getByRole('button', { name: '로그인' }))
}

beforeEach(() => {
  hasCookie = false
  loginFailure = null
  requested.length = 0
  vi.stubGlobal('fetch', server)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('로그인하면 보던 주소로 돌아가고 프로젝트 목록이 보인다', async () => {
  await open('/p/BLOG/board?due=today')
  expect(address()).toBe('/login')

  await signIn('right')

  expect(await screen.findByRole('link', { name: /^이사 준비/ })).toBeTruthy()
  expect(screen.getByLabelText('열린 이슈 3개')).toBeTruthy()
  expect(address()).toBe('/p/BLOG/board?due=today')
  expect(screen.getAllByRole('link', { current: 'page' })[0].textContent).toContain('블로그 리뉴얼')
  expect(screen.getByRole('heading', { name: /블로그 리뉴얼/ })).toBeTruthy()
})

test('비밀번호가 틀리면 이유를 보여주고 입력은 남긴다', async () => {
  await open('/login')
  await signIn('wrong')

  expect((await screen.findByRole('alert')).textContent).toBe('이메일 또는 비밀번호가 올바르지 않습니다.')
  expect(screen.getByLabelText<HTMLInputElement>('이메일').value).toBe('me@mytrack.local')
})

test('너무 많이 틀리면 남은 시간 동안 버튼을 막는다', async () => {
  loginFailure = Response.json(
    { title: 'x', status: 429, detail: '시도가 너무 많습니다.', instance: '/' },
    { status: 429, headers: { 'Retry-After': '2' } },
  )
  await open('/login')
  await signIn('wrong')

  expect((await screen.findByRole<HTMLButtonElement>('button', { name: '2초 뒤 다시 시도' })).disabled).toBe(true)
  const button = await screen.findByRole<HTMLButtonElement>('button', { name: '로그인' }, { timeout: 4000 })
  expect(button.disabled).toBe(false)
})

test('쿠키가 있으면 로그인 화면 없이 바로 열리고, 로그아웃하면 로그인 화면으로 간다', async () => {
  hasCookie = true
  await open('/')
  expect(await screen.findByRole('link', { name: /^블로그 리뉴얼/ })).toBeTruthy()
  expect(address()).toBe('/today')

  await userEvent.click(screen.getByRole('button', { name: '로그아웃' }))

  expect(await screen.findByLabelText('이메일')).toBeTruthy()
  expect(screen.queryByText('블로그 리뉴얼')).toBeNull()
})

test('보관함은 펼칠 때 불러온다', async () => {
  hasCookie = true
  await open('/today')
  await screen.findByRole('link', { name: /^블로그 리뉴얼/ })
  expect(requested).not.toContain('/api/v1/projects?archived=true')

  await userEvent.click(screen.getByText('보관함'))

  expect(await screen.findByRole('link', { name: /^옛날 프로젝트/ })).toBeTruthy()
})

test('보관한 프로젝트의 주소도 열리고, 없는 주소는 안내한다', async () => {
  hasCookie = true
  await open('/p/OLD')
  expect(await screen.findByRole('heading', { name: /옛날 프로젝트/ })).toBeTruthy()
  cleanup()
  await open('/p/NOPE')
  expect(await screen.findByText('NOPE 프로젝트를 찾을 수 없습니다.')).toBeTruthy()
  cleanup()
  await open('/nowhere')
  expect(await screen.findByText('없는 주소입니다.')).toBeTruthy()
})
