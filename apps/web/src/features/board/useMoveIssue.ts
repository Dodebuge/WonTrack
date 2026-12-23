import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { api, errorMessage, unwrap } from '../../api/client'
import { showError, showUndo } from '../../shared/toast'
import type { Issue } from '../issue/issue'
import { refreshIssues, storeIssue } from '../issue/issueActions'
import type { Project } from '../projects/useProjects'
import { type Anchor, anchorAt } from './anchor'
import { boardCache } from './boardCache'
import { type BoardColumn, type BoardScope, columnKey } from './useBoard'

type Move = {
  /** 옮기기 전의 이슈 */
  issue: Issue
  fromIndex: number
  to: Issue['state']
  toIndex: number
  anchor: Anchor
  isUndo: boolean
}

/** 보드에서 카드를 옮기는 모든 방법. 화면에 먼저 반영하고, 실패하면 그 카드만 되돌립니다. */
export function useMoveIssue(projects: Project[], scope: BoardScope) {
  const queryClient = useQueryClient()
  const cache = boardCache(queryClient, scope)
  /** 저장 중인 카드. 끝나야 다음 이동에 쓸 version 을 알 수 있습니다. */
  const saving = useRef(new Set<string>())

  const mutation = useMutation({
    mutationKey: ['issues', 'move'],
    // 앞의 이동이 끝나야 그 카드를 기준 삼은 다음 이동이 맞으므로 차례로 보냅니다.
    scope: { id: 'board' },
    mutationFn: ({ issue, to, anchor }: Move) =>
      unwrap(
        api.POST('/api/v1/issues/{idOrKey}/move', {
          params: { path: { idOrKey: issue.id } },
          body: { stateId: to.id, version: issue.version, ...anchor },
        }),
      ),
    onSuccess: (saved, { issue, fromIndex, isUndo }) => {
      storeIssue(queryClient, saved)
      if (isUndo || saved.state.id === issue.state.id) return
      showUndo(`${saved.key} 을(를) '${saved.state.name}'(으)로 옮겼습니다.`, () => {
        move(saved, issue.state, fromIndex, true)
      })
    },
    onError: (error, { issue, to, fromIndex }) => {
      cache.move(issue, to, issue.state, fromIndex)
      showError(`${issue.key} 을(를) 옮기지 못했습니다. ${errorMessage(error)}`)
    },
    onSettled: (_data, _error, { issue }) => {
      saving.current.delete(issue.id)
      // 뒤에 남은 이동이 있으면 아직 저장되지 않은 자리가 옛 값으로 덮이므로 마지막에 한 번만 새로 읽습니다.
      if (queryClient.isMutating({ mutationKey: ['issues'] }) > 1) return
      refreshIssues(queryClient)
    },
  })

  const statesOf = (issue: Issue) => projects.find((project) => project.id === issue.projectId)?.states ?? []

  /** 그 칸에 해당하는, 이슈의 프로젝트에 있는 상태 */
  const stateFor = (issue: Issue, column: BoardColumn) =>
    statesOf(issue).find((state) => columnKey(state) === columnKey(column))

  /** `index` 는 옮기는 카드를 뺀 칸에서의 자리입니다. */
  function move(shown: Issue, column: BoardColumn, index: number, isUndo = false) {
    // 끄는 사이에 새로 읽었을 수 있으므로 version 은 캐시의 것을 씁니다.
    const issue = cache.find(shown.id, [shown.state]) ?? shown
    const to = stateFor(issue, column)
    if (!to || saving.current.has(issue.id)) return
    const fromIndex = cache.read(issue.state).findIndex((item) => item.id === issue.id)
    // 검색어를 막 바꿔 앞의 결과가 잠깐 보이는 동안에는 옮길 자리를 알 수 없습니다.
    if (fromIndex < 0 && !isUndo) return
    if (to.id === issue.state.id && index === fromIndex) return

    const others = cache.read(to).filter((item) => item.id !== issue.id)
    const toIndex = Math.min(index, others.length)
    const anchor = anchorAt(others, toIndex, issue.projectId, to.isResolved)
    saving.current.add(issue.id)
    // 진행 중인 조회가 늦게 와서 옮긴 자리를 덮지 않게 합니다.
    void queryClient.cancelQueries({ queryKey: ['issues'] })
    cache.move({ ...issue, state: to }, issue.state, to, toIndex)
    mutation.mutate({ issue, fromIndex, to, toIndex, anchor, isUndo })
  }

  /** 앞뒤 상태로 한 칸. 그 방향에 상태가 없으면 undefined. */
  function neighborState(issue: Issue, offset: 1 | -1) {
    const states = statesOf(issue)
    return states[states.findIndex((state) => state.id === issue.state.id) + offset]
  }

  return {
    move,
    stateFor,
    neighborState,

    /** 프로젝트가 하나인 보드에서 그 칸의 상태 */
    columnState(column: BoardColumn) {
      const [project] = projects
      const state = project?.states.find((item) => columnKey(item) === columnKey(column))
      return state && { ...state, projectId: project.id }
    },

    step(issue: Issue, offset: 1 | -1) {
      const to = neighborState(issue, offset)
      if (to) move(issue, to, to.isResolved ? 0 : Infinity)
    },

    /** 칸 안에서 같은 프로젝트의 앞뒤 카드와 자리를 바꿉니다. */
    reorder(issue: Issue, offset: 1 | -1) {
      const issues = cache.read(issue.state)
      const isTarget = (item: Issue) => item.projectId === issue.projectId
      const from = issues.findIndex((item) => item.id === issue.id)
      const index =
        offset < 0
          ? issues.findLastIndex((item, i) => i < from && isTarget(item))
          : issues.findIndex((item, i) => i > from && isTarget(item))
      if (index >= 0) move(issue, issue.state, index)
    },
  }
}

export type BoardMoves = ReturnType<typeof useMoveIssue>
