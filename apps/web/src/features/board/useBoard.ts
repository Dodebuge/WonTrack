import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api, unwrap } from '../../api/client'
import type { components } from '../../api/schema'
import type { Project } from '../projects/useProjects'

export type Issue = components['schemas']['IssueResponse']

/** 이름과 완료 여부가 같은 상태를 한 칸에 모읍니다. 이슈의 `state` 도 그대로 칸으로 쓸 수 있습니다. */
export type BoardColumn = { name: string; isResolved: boolean }

export const columnKey = ({ name, isResolved }: BoardColumn) => `${isResolved ? 'resolved' : 'open'}:${name}`

export const isInColumn = (issue: Issue, column: BoardColumn) => columnKey(issue.state) === columnKey(column)

export const openIssuesKey = (projectId?: string) => ['issues', 'open', { projectId }] as const
export const resolvedIssuesKey = (state: string, projectId?: string) =>
  ['issues', 'resolved', { projectId, state }] as const

/** 보드의 칸. 프로젝트가 여럿이면 이름이 같은 상태를 합치고 완료 계열을 뒤에 둡니다. */
export function columnsOf(projects: Project[]): BoardColumn[] {
  const columns = new Map<string, BoardColumn>()
  for (const { name, isResolved } of projects.flatMap((project) => project.states)) {
    columns.set(columnKey({ name, isResolved }), { name, isResolved })
  }
  const all = [...columns.values()]
  if (projects.length === 1) return all
  return [...all.filter((column) => !column.isResolved), ...all.filter((column) => column.isResolved)]
}

/** 열린 이슈는 칸마다 개수가 정확해야 하므로 끝 쪽까지 모두 읽습니다. */
export function useOpenIssues(projectId?: string) {
  return useQuery({
    queryKey: openIssuesKey(projectId),
    queryFn: async ({ signal }) => {
      const issues: Issue[] = []
      let cursor: string | undefined
      do {
        const query = { projectId, resolved: false, sort: 'rank', limit: 100, cursor }
        const page = await unwrap(api.GET('/api/v1/issues', { params: { query }, signal }))
        issues.push(...page.items)
        cursor = page.nextCursor ?? undefined
      } while (cursor)
      return issues
    },
  })
}

/** 완료 계열 칸. 새로 완료한 것이 칸 맨 뒤에 붙으므로 거꾸로 읽어 최근 것부터 봅니다. */
export function useResolvedIssues(state: string, projectId?: string) {
  return useInfiniteQuery({
    queryKey: resolvedIssuesKey(state, projectId),
    queryFn: ({ pageParam, signal }) => {
      const query = {
        projectId,
        state: [state],
        resolved: true,
        sort: '-rank',
        limit: 20,
        cursor: pageParam,
      }
      return unwrap(api.GET('/api/v1/issues', { params: { query }, signal }))
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: (data) => data.pages.flatMap((page) => page.items),
  })
}
