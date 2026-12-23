import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Issue, IssueChanges } from './issue'
import { createIssueEditor } from './issueEditor'

const initial = {
  id: 'i1',
  key: 'BLOG-1',
  title: '댓글',
  description: '처음',
  state: { id: 'todo', name: '할 일', isResolved: false },
  priority: 2,
  dueDate: null,
  tags: [],
  version: 1,
} as unknown as Issue

class Conflict extends Error {}

let server: Issue
let sent: IssueChanges[]
let failure: Error | null
const onReverted = vi.fn()

function editor() {
  return createIssueEditor({
    issue: initial,
    patch: async (issue, changes) => {
      sent.push(changes)
      if (failure) throw failure
      if (issue.version !== server.version) throw new Conflict()
      const { stateId, ...fields } = changes
      const state = stateId ? { ...server.state, id: stateId } : server.state
      server = { ...server, ...fields, state, version: server.version + 1 } as Issue
      return server
    },
    fetchLatest: async () => server,
    isConflict: (error) => error instanceof Conflict,
    onSaved: () => {},
    onReverted,
  })
}
const changedElsewhere = (change: Partial<Issue>) => {
  server = { ...server, ...change, version: server.version + 1 }
}

beforeEach(() => {
  vi.useFakeTimers()
  server = initial
  sent = []
  failure = null
  onReverted.mockClear()
})
afterEach(() => vi.useRealTimers())

test('글은 멈추고 0.8초 뒤에 한 번만, 고르는 값은 바로 저장한다', async () => {
  const it = editor()
  it.change({ title: '댓글 기' })
  await vi.advanceTimersByTimeAsync(700)
  it.change({ title: '댓글 기능' })
  await vi.advanceTimersByTimeAsync(700)
  expect(sent).toEqual([])
  await vi.advanceTimersByTimeAsync(100)
  expect(sent).toEqual([{ title: '댓글 기능' }])

  it.change({ priority: 0 })
  expect(sent).toHaveLength(2)
  await vi.advanceTimersByTimeAsync(0)
  expect(it.getState()).toMatchObject({ draft: {}, issue: { title: '댓글 기능', priority: 0, version: 3 } })
})

test('쓰는 중의 끝 공백은 지우지 않고, 빈 제목은 보내지 않는다', async () => {
  const it = editor()
  it.change({ title: '댓글 기능 ' })
  await vi.advanceTimersByTimeAsync(800)
  expect(server.title).toBe('댓글 기능')
  expect(it.getState().draft.title).toBe('댓글 기능 ')

  it.change({ title: ' ' })
  await it.blur()
  expect(sent).toHaveLength(1)
  expect(it.getState().draft).toEqual({})
})

test('저장하는 사이에 더 쓴 것은 이어서 저장한다', async () => {
  const it = editor()
  it.change({ description: '하나' })
  const saving = it.save()
  it.change({ description: '하나 둘' })
  await saving
  expect(sent).toEqual([{ description: '하나' }, { description: '하나 둘' }])
  expect(it.hasUnsaved()).toBe(false)
})

test('다른 항목만 바뀐 409 는 조용히 합친다', async () => {
  const it = editor()
  it.change({ description: '내 글' })
  changedElsewhere({ priority: 0 })
  await it.save()
  expect(server).toMatchObject({ description: '내 글', priority: 0 })
  expect(it.getState().problem).toBeNull()
})

test('같은 항목이 바뀌었으면 최신 내용을 보여주고 내 글을 남긴다', async () => {
  const it = editor()
  it.change({ description: '내 글' })
  changedElsewhere({ description: '남의 글' })
  await it.save()
  expect(server.description).toBe('남의 글')
  expect(it.getState()).toMatchObject({
    issue: { description: '남의 글' },
    draft: {},
    problem: { type: 'conflict', description: '내 글' },
  })
})

test('고치는 중에 새로 읽은 값이 와도 덮어쓰지 않고 충돌로 다룬다', async () => {
  const it = editor()
  it.change({ description: '내 글' })
  changedElsewhere({ description: '남의 글' })
  it.receive(server)
  await it.save()
  expect(server.description).toBe('남의 글')
})

test('실패하면 고른 값은 되돌리고 쓴 글은 남겨 다시 저장한다', async () => {
  const it = editor()
  failure = new Error('offline')
  it.change({ description: '내 글' })
  it.change({ priority: 0 })
  await it.save()
  expect(it.getState()).toMatchObject({ draft: { description: '내 글' }, problem: { type: 'failed' } })
  expect(it.getState().draft.priority).toBeUndefined()
  expect(onReverted).toHaveBeenCalledOnce()

  failure = null
  await it.save()
  expect(server).toMatchObject({ description: '내 글', priority: 2 })
  expect(it.getState().problem).toBeNull()
})
