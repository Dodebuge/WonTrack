import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { components } from '../api/schema'
import { session } from '../api/session'
import { App } from './App'
import { createQueryClient } from './queryClient'

type Project = components['schemas']['ProjectResponse']
type Issue = components['schemas']['IssueResponse']

const at = '2026-12-01T00:00:00Z'
const project = (key: string, name: string): Project => ({
  id: `id-${key}`,
  key,
  name,
  description: null,
  color: '#0B4F8A',
  archivedAt: null,
  issueCount: 0,
  openIssueCount: 0,
  states: [
    { id: `${key}-todo`, name: '할 일', isResolved: false },
    { id: `${key}-doing`, name: '진행 중', isResolved: false },
    { id: `${key}-done`, name: '완료', isResolved: true },
  ],
  createdAt: at,
  updatedAt: at,
  version: 1,
})

let projects: Project[] = []
let issues: Issue[] = []
let bodies: Record<string, unknown>[] = []

function addIssue(owner: Project, stateName: string, title: string, change: Partial<Issue> = {}) {
  const number = issues.length + 1
  const state = owner.states.find((item) => item.name === stateName)!
  issues.push({
    id: `issue-${number}`,
    key: `${owner.key}-${number}`,
    projectId: owner.id,
    number,
    title,
    description: '',
    state,
    priority: 2,
    dueDate: null,
    tags: [],
    resolvedAt: state.isResolved ? at : null,
    createdAt: at,
    updatedAt: at,
    version: 1,
    ...change,
  })
}

const problem = (status: number, detail: string, errors?: { field: string; message: string }[]) =>
  Response.json({ title: 'x', status, detail, instance: '/', errors }, { status })

/** 필요한 만큼만 흉내 낸 core-api. 이슈는 넣은 순서가 board_rank 순서입니다. */
async function server(request: Request): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url)
  const [, id, action] = /^\/api\/v1\/projects\/([^/]+)\/?(.*)$/.exec(pathname) ?? []
  const found = projects.find((item) => item.id === id)

  if (pathname === '/api/v1/auth/refresh') {
    return Response.json({ accessToken: 't', tokenType: 'Bearer', expiresIn: 900 })
  }
  if (pathname === '/api/v1/me') {
    return Response.json({ id: 'u', email: 'a@b.c', displayName: 'me', timezone: 'Asia/Seoul' })
  }
  if (pathname === '/api/v1/issues') {
    const cursor = Number(searchParams.get('cursor') ?? 0)
    const end = cursor + Number(searchParams.get('limit'))
    const states = searchParams.getAll('state')
    const matched = issues.filter(
      (issue) =>
        (searchParams.get('projectId') ?? issue.projectId) === issue.projectId &&
        String(issue.state.isResolved) === searchParams.get('resolved') &&
        (states.length === 0 || states.includes(issue.state.name)),
    )
    if (searchParams.get('sort') === '-rank') matched.reverse()
    return Response.json({
      items: matched.slice(cursor, end),
      nextCursor: end < matched.length ? String(end) : null,
    })
  }
  if (pathname.endsWith('/move')) {
    const body = await request.json()
    bodies.push(body)
    const issue = issues.find((item) => pathname.includes(`/${item.id}/`))!
    if (body.version !== issue.version) return problem(409, '버전이 다릅니다.')
    const state = projects.flatMap((item) => item.states).find((item) => item.id === body.stateId)!
    const moved = { ...issue, state, version: issue.version + 1 }
    issues = issues.filter((item) => item !== issue)
    const anchor = issues.findIndex((item) => item.id === (body.afterIssueId ?? body.beforeIssueId))
    issues.splice(anchor < 0 ? issues.length : anchor + (body.afterIssueId ? 1 : 0), 0, moved)
    return Response.json(moved)
  }
  if (pathname === '/api/v1/projects' && request.method === 'GET') {
    const archived = searchParams.get('archived') === 'true'
    return Response.json({ items: projects.filter((item) => (item.archivedAt !== null) === archived) })
  }
  if (pathname === '/api/v1/projects') {
    const body = await request.json()
    bodies.push(body)
    if (!body.name) return problem(400, '입력을 확인해 주세요.', [{ field: 'name', message: '이름은 1~100자입니다.' }])
    if (projects.some((item) => item.key === body.key)) return problem(409, '이미 쓰고 있는 프로젝트 키입니다.')
    const created = { ...project(body.key, body.name), color: body.color }
    projects.push(created)
    return Response.json(created, { status: 201 })
  }
  if (!found) return problem(404, '없습니다.')
  if (request.method === 'GET') return Response.json(found)
  let change: Partial<Project> = { archivedAt: action === 'archive' ? at : null }
  if (request.method === 'PATCH') {
    const { version, ...fields } = await request.json()
    bodies.push(fields)
    if (version !== found.version) return problem(409, '버전이 다릅니다.')
    change = fields
  }
  const updated = { ...found, ...change, version: found.version + 1 }
  projects = projects.map((item) => (item === found ? updated : item))
  return Response.json(updated)
}

function Address() {
  return <output data-testid="address">{useLocation().pathname}</output>
}
const address = () => screen.getByTestId('address').textContent

async function open(path: string) {
  await session.restore()
  render(
    <MemoryRouter initialEntries={[path]}>
      <App queryClient={createQueryClient()} />
      <Address />
    </MemoryRouter>,
  )
}
const column = (name: string) => screen.findByRole('region', { name: new RegExp(`^${name}`) })
const button = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  projects = [project('BLOG', '블로그 리뉴얼'), project('MOVE', '이사 준비')]
  issues = []
  bodies = []
  vi.stubGlobal('fetch', server)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('보드에 상태별 칸과 카드, 개수가 보인다', async () => {
  const [blog, move] = projects
  addIssue(blog, '할 일', '도메인 갱신', { priority: 0, dueDate: '2020-01-01', tags: ['관리'] })
  addIssue(blog, '할 일', '글꼴 고르기')
  addIssue(blog, '완료', '생성기 교체', { dueDate: '2020-01-01' })
  addIssue(move, '할 일', '짐 싸기')
  await open('/p/BLOG/board')

  const todo = await column('할 일 2')
  const [first, second] = within(todo).getAllByRole('article')
  expect(first.textContent).toMatch(/BLOG-1.*도메인 갱신.*관리.*긴급.*일 지남/)
  expect(second.textContent).toContain('글꼴 고르기')
  expect((await column('진행 중 0')).textContent).toContain('여기로 끌어 놓으세요')
  // 완료한 이슈는 마감이 지났다고 하지 않습니다.
  expect((await column('완료 1')).textContent).toContain('2020년 1월 1일')
  expect(screen.queryByText('짐 싸기')).toBeNull()
})

test('열린 이슈는 100개가 넘어도 모두, 완료한 이슈는 최근 20개씩 읽는다', async () => {
  for (let i = 1; i <= 101; i++) addIssue(projects[0], '할 일', `할 일 ${i}`)
  for (let i = 1; i <= 25; i++) addIssue(projects[0], '완료', `완료 ${i}`)
  await open('/p/BLOG/board')

  expect(await column('할 일 101')).toBeTruthy()
  const done = await column('완료 20\\+')
  expect(within(done).getAllByRole('article')[0].textContent).toContain('완료 25')

  await userEvent.click(within(done).getByRole('button', { name: '더 보기' }))

  expect(within(await column('완료 25')).queryByRole('button', { name: '더 보기' })).toBeNull()
})

test('모든 프로젝트 보드는 같은 이름의 칸을 합치고 프로젝트를 표시한다', async () => {
  projects[1].states.push({ id: 'review', name: '검토', isResolved: false })
  addIssue(projects[0], '할 일', '도메인 갱신')
  addIssue(projects[1], '할 일', '짐 싸기')
  await open('/all/board')

  const todo = await column('할 일 2')
  expect(within(todo).getByRole('img', { name: '블로그 리뉴얼' })).toBeTruthy()
  expect(within(todo).getByRole('img', { name: '이사 준비' })).toBeTruthy()
  const titles = screen.getAllByRole('heading', { level: 2 }).map((title) => title.textContent)
  expect(titles.map((title) => title?.replace(/ \d+$/, ''))).toEqual(['할 일', '진행 중', '검토', '완료'])
})

test('이슈를 불러오지 못하면 다시 시도할 수 있다', async () => {
  let isBroken = true
  vi.stubGlobal('fetch', (request: Request) =>
    isBroken && request.url.includes('/issues') ? problem(400, 'x') : server(request),
  )
  await open('/p/BLOG/board')
  expect(await screen.findByText('이슈를 불러오지 못했습니다.')).toBeTruthy()

  isBroken = false
  await userEvent.click(button('다시 시도'))

  expect(await column('할 일 0')).toBeTruthy()
})

test('프로젝트가 없으면 만들기로 안내하고, 만들면 그 보드로 간다', async () => {
  projects = []
  await open('/all/board')
  await userEvent.click(await screen.findByRole('link', { name: '프로젝트 만들기' }))

  await userEvent.type(screen.getByLabelText('키'), 'home')
  await userEvent.click(button('만들기'))
  expect(await screen.findByText('이름은 1~100자입니다.')).toBeTruthy()

  await userEvent.type(screen.getByLabelText('이름'), '집 정리')
  await userEvent.click(screen.getByRole('radio', { name: '초록' }))
  await userEvent.click(button('만들기'))

  expect(await screen.findByRole('heading', { name: /집 정리/ })).toBeTruthy()
  expect(address()).toBe('/p/HOME/board')
  expect(bodies.at(-1)).toEqual({ name: '집 정리', key: 'HOME', color: '#2E7D32' })
  expect(screen.getByRole('link', { name: /^집 정리/ })).toBeTruthy()
})

test('키를 바꾸면 바꾼 항목만 보내고 새 주소로 옮긴다', async () => {
  await open('/p/BLOG/settings')
  const key = await screen.findByLabelText<HTMLInputElement>('키')
  await userEvent.clear(key)
  await userEvent.type(key, 'SITE')
  await userEvent.click(button('저장'))

  expect(await screen.findByText('저장했습니다.')).toBeTruthy()
  expect(address()).toBe('/p/SITE/settings')
  expect(bodies).toEqual([{ key: 'SITE' }])
})

test('다른 곳에서 먼저 바꿨으면 알리고, 다시 저장하면 내가 바꾼 항목만 덮어쓴다', async () => {
  await open('/p/BLOG/settings')
  const name = await screen.findByLabelText<HTMLInputElement>('이름')
  projects[0] = { ...projects[0], color: '#2E7D32', version: 2 }
  await userEvent.type(name, ' 2')
  await userEvent.click(button('저장'))

  expect((await screen.findByText(/다른 곳에서 바뀌었습니다/)).getAttribute('role')).toBe('alert')
  expect(name.value).toBe('블로그 리뉴얼 2')
  await userEvent.click(button('저장'))

  expect(await screen.findByText('저장했습니다.')).toBeTruthy()
  expect(projects[0]).toMatchObject({ name: '블로그 리뉴얼 2', color: '#2E7D32' })
  expect(screen.getByRole<HTMLInputElement>('radio', { name: '초록' }).checked).toBe(true)
})

test('보관한 직후에도 쓰던 내용을 그대로 저장할 수 있다', async () => {
  await open('/p/BLOG/settings')
  await userEvent.type(await screen.findByLabelText('이름'), ' 2')
  await userEvent.click(button('프로젝트 보관'))
  await screen.findByText('보관됨')
  await userEvent.click(button('저장'))

  expect(await screen.findByText('저장했습니다.')).toBeTruthy()
  expect(bodies).toEqual([{ name: '블로그 리뉴얼 2' }])
})

test('보관하면 목록에서 빠지고, 해제하면 돌아온다', async () => {
  await open('/p/BLOG/settings')
  await userEvent.click(await screen.findByRole('button', { name: '프로젝트 보관' }))

  expect(await screen.findByText('보관됨')).toBeTruthy()
  expect(screen.queryByRole('link', { name: /^블로그 리뉴얼/ })).toBeNull()

  await userEvent.click(button('보관 해제'))

  expect(await screen.findByRole('link', { name: /^블로그 리뉴얼/ })).toBeTruthy()
  await waitFor(() => expect(screen.queryByText('보관됨')).toBeNull())
})

const titlesIn = async (name: string) =>
  within(await column(name))
    .queryAllByRole('article')
    .map((card) => card.getAttribute('aria-label')?.replace(/^\S+ /, ''))

test('카드에서 ] 와 Alt+화살표로 옮기고, 초점이 카드를 따라간다', async () => {
  for (const title of ['하나', '둘', '셋']) addIssue(projects[0], '할 일', title)
  await open('/p/BLOG/board')
  ;(await screen.findByRole('article', { name: /하나/ })).focus()

  await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}')
  await waitFor(async () => expect(await titlesIn('할 일')).toEqual(['둘', '하나', '셋']))
  expect(bodies.at(-1)).toMatchObject({ stateId: 'BLOG-todo', afterIssueId: 'issue-2' })
  await waitFor(() => expect(issues[1]).toMatchObject({ title: '하나', version: 2 }))
  await new Promise((resolve) => setTimeout(resolve, 20))

  await userEvent.keyboard(']')
  expect(await titlesIn('진행 중 1')).toEqual(['하나'])
  expect(document.activeElement?.getAttribute('aria-label')).toContain('하나')
})

test('상태를 바꾸면 되돌릴 수 있고, 원래 자리로 돌아온다', async () => {
  for (const title of ['하나', '둘', '셋']) addIssue(projects[0], '할 일', title)
  await open('/p/BLOG/board')
  const card = await screen.findByRole('article', { name: /둘/ })
  await userEvent.click(within(card).getByRole('button', { name: '다음 단계로: 진행 중' }))
  expect(await screen.findByText(/'진행 중'\(으\)로 옮겼습니다/)).toBeTruthy()

  await userEvent.keyboard('{Control>}z{/Control}')

  await waitFor(async () => expect(await titlesIn('할 일 3')).toEqual(['하나', '둘', '셋']))
  await waitFor(() => expect(issues.map((issue) => issue.title)).toEqual(['하나', '둘', '셋']))
})

test('저장하지 못하면 원래 자리로 돌아오고 알린다', async () => {
  for (const title of ['하나', '둘', '셋']) addIssue(projects[0], '할 일', title)
  await open('/p/BLOG/board')
  const card = await screen.findByRole('article', { name: /둘/ })
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))

  await userEvent.click(within(card).getByRole('button', { name: /다음 단계로/ }))

  expect((await screen.findByRole('alert')).textContent).toMatch(/BLOG-2.*옮기지 못했습니다.*연결하지 못했습니다/)
  expect(await titlesIn('할 일 3')).toEqual(['하나', '둘', '셋'])
})
