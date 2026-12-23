import { expect, test } from 'vitest'
import type { Issue } from '../issue/issue'
import { anchorAt } from './anchor'

const issue = (id: string, projectId: string) => ({ id, projectId }) as Issue
const mixed = [issue('a1', 'a'), issue('b1', 'b'), issue('a2', 'a')]

test.each([
  ['맨 위', 0, 'a', false, { beforeIssueId: 'a1' }],
  ['다른 프로젝트 카드 바로 뒤면 그 앞의 같은 프로젝트 카드', 2, 'a', false, { afterIssueId: 'a1' }],
  ['맨 아래', 3, 'a', false, { afterIssueId: 'a2' }],
  ['거꾸로 보이는 칸의 맨 위', 0, 'a', true, { afterIssueId: 'a1' }],
  ['거꾸로 보이는 칸의 맨 아래', 3, 'a', true, { beforeIssueId: 'a2' }],
  ['같은 프로젝트 카드가 없음', 1, 'c', false, {}],
])('%s', (_name, index, projectId, isReversed, expected) => {
  expect(anchorAt(mixed, index, projectId, isReversed)).toEqual(expected)
})
