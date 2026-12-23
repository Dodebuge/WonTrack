import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import type { components } from '../../api/schema'
import { type BoardColumn, type Issue, isInColumn, openIssuesKey, resolvedIssuesKey } from './useBoard'

type ResolvedPages = InfiniteData<components['schemas']['IssueListResponse']>

/** 보드 하나가 쓰는 캐시. 화면에 보이는 순서 그대로 읽고 씁니다. */
export function boardCache(queryClient: QueryClient, projectId: string | undefined) {
  function read(column: BoardColumn): Issue[] {
    if (column.isResolved) {
      const data = queryClient.getQueryData<ResolvedPages>(resolvedIssuesKey(column.name, projectId))
      return data?.pages.flatMap((page) => page.items) ?? []
    }
    const open = queryClient.getQueryData<Issue[]>(openIssuesKey(projectId)) ?? []
    return open.filter((issue) => isInColumn(issue, column))
  }

  function write(column: BoardColumn, issues: Issue[]) {
    if (column.isResolved) {
      queryClient.setQueryData<ResolvedPages>(
        resolvedIssuesKey(column.name, projectId),
        // 쪽 나눔은 다음에 새로 읽을 때 다시 맞춰지므로 첫 쪽에 모읍니다.
        (old) =>
          old && {
            ...old,
            pages: old.pages.map((page, index) => ({ ...page, items: index === 0 ? issues : [] })),
          },
      )
      return
    }
    queryClient.setQueryData<Issue[]>(
      openIssuesKey(projectId),
      (old) => old && [...old.filter((issue) => !isInColumn(issue, column)), ...issues],
    )
  }

  return {
    read,

    find: (id: string, columns: BoardColumn[]) => columns.flatMap(read).find((issue) => issue.id === id),

    /** 카드를 `from` 에서 빼서 `to` 의 `index` 자리에 넣습니다. `issue.state` 는 `to` 의 상태여야 합니다. */
    move(issue: Issue, from: BoardColumn, to: BoardColumn, index: number) {
      write(
        from,
        read(from).filter((item) => item.id !== issue.id),
      )
      write(
        to,
        read(to)
          .filter((item) => item.id !== issue.id)
          .toSpliced(index, 0, issue),
      )
    },

    replace(issue: Issue) {
      const column = issue.state
      write(
        column,
        read(column).map((item) => (item.id === issue.id ? issue : item)),
      )
    },
  }
}
