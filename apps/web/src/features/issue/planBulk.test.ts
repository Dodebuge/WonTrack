import { expect, test } from 'vitest'
import type { Project } from '../projects/useProjects'
import type { Issue } from './issue'
import { planBulk } from './issueActions'

const states = (key: string, names: string[]) => names.map((name) => ({ id: `${key}-${name}`, name, isResolved: false }))
const projects = [
  { id: 'a', states: states('a', ['할 일', '검토']) },
  { id: 'b', states: states('b', ['할 일']) },
] as unknown as Project[]
const issue = (id: string, projectId: string, state: string, change: Partial<Issue> = {}) =>
  ({ id, projectId, state: { id: `${projectId}-${state}` }, priority: 2, tags: [], ...change }) as unknown as Issue

test('상태는 프로젝트마다 따로 보내고, 없는 상태는 건너뛴다', () => {
  const issues = [issue('1', 'a', '할 일'), issue('2', 'a', '검토'), issue('3', 'b', '할 일')]
  expect(planBulk(issues, { type: 'state', name: '검토' }, projects)).toEqual({
    groups: [{ ids: ['1'], set: { stateId: 'a-검토' } }],
    undo: [{ ids: ['1'], set: { stateId: 'a-할 일' } }],
    skipped: 1,
  })
})

test('되돌리면 저마다의 원래 우선순위로 간다', () => {
  const issues = [issue('1', 'a', '할 일', { priority: 0 }), issue('2', 'a', '할 일'), issue('3', 'a', '할 일', { priority: 3 })]
  const plan = planBulk(issues, { type: 'priority', priority: 0 }, projects)
  expect(plan.groups).toEqual([{ ids: ['2', '3'], set: { priority: 0 } }])
  expect(plan.undo).toEqual([
    { ids: ['2'], set: { priority: 2 } },
    { ids: ['3'], set: { priority: 3 } },
  ])
})

test('원래 있던 태그는 되돌릴 때 빼지 않는다', () => {
  const issues = [issue('1', 'a', '할 일', { tags: ['Bug'] }), issue('2', 'a', '할 일')]
  expect(planBulk(issues, { type: 'addTag', tag: 'bug' }, projects).undo).toEqual([
    { ids: ['2'], set: { removeTags: ['bug'] } },
  ])
})
