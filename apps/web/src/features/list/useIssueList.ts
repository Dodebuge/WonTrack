import { useInfiniteQuery } from '@tanstack/react-query'
import { api, unwrap } from '../../api/client'
import { keepWithinProject } from '../board/useBoard'
import type { IssueFilter } from '../issue/filter'

export const DEFAULT_SORT = '-created'
const SORTS = ['created', 'priority', 'due', 'updated']

/** 주소에 모르는 정렬이 적혀 있으면 기본으로 봅니다. */
export function readSort(params: URLSearchParams): string {
  const sort = params.get('sort') ?? DEFAULT_SORT
  return SORTS.includes(sort.replace(/^-/, '')) ? sort : DEFAULT_SORT
}

export function useIssueList(scope: { projectId?: string } & IssueFilter, sort: string) {
  return useInfiniteQuery({
    queryKey: ['issues', 'list', { ...scope, sort }],
    queryFn: ({ pageParam, signal }) => {
      const query = { ...scope, sort, limit: 50, cursor: pageParam }
      return unwrap(api.GET('/api/v1/issues', { params: { query }, signal }))
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    placeholderData: keepWithinProject(scope.projectId),
    select: (data) => data.pages.flatMap((page) => page.items),
  })
}
