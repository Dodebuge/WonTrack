import { type InfiniteData, type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api, errorMessage, unwrap } from '../../api/client'
import type { components } from '../../api/schema'
import { showError, showInfo, showUndo } from '../../shared/toast'
import type { Project } from '../projects/useProjects'
import type { Issue, IssueChanges, State } from './issue'

type BulkSet = components['schemas']['BulkChanges']
type BulkGroup = { ids: string[]; set: BulkSet }

export type BulkChange =
  | { type: 'state'; name: string }
  | { type: 'priority'; priority: number }
  | { type: 'addTag'; tag: string }
  | { type: 'removeTag'; tag: string }

const MAX_BULK = 100

export const issueDetailKey = (key: string) => ['issues', 'detail', key] as const

export const fetchIssue = (idOrKey: string, signal?: AbortSignal) =>
  unwrap(api.GET('/api/v1/issues/{idOrKey}', { params: { path: { idOrKey } }, signal }))

export const patchIssue = (id: string, version: number, changes: IssueChanges) =>
  unwrap(
    api.PATCH('/api/v1/issues/{idOrKey}', {
      params: { path: { idOrKey: id } },
      body: { ...changes, version },
    }),
  )

/** 받아 둔 모든 이슈 캐시(보드, 목록, 오늘, 상세)에서 같은 이슈를 새 값으로 바꿉니다. */
export function storeIssue(queryClient: QueryClient, issue: Issue) {
  const inList = (items: Issue[]) => items.map((item) => (item.id === issue.id ? issue : item))
  queryClient.setQueriesData<Issue[]>({ queryKey: ['issues', 'open'] }, (old) => old && inList(old))
  for (const kind of ['resolved', 'list']) {
    queryClient.setQueriesData<InfiniteData<components['schemas']['IssueListResponse']>>(
      { queryKey: ['issues', kind] },
      (old) => old && { ...old, pages: old.pages.map((page) => ({ ...page, items: inList(page.items) })) },
    )
  }
  queryClient.setQueryData<Issue>(issueDetailKey(issue.key), (old) => old && issue)
}

/** 이슈가 바뀐 뒤 목록과 개수를 새로 읽습니다. */
export function refreshIssues(queryClient: QueryClient) {
  for (const queryKey of [['issues'], ['projects'], ['tags']]) {
    void queryClient.invalidateQueries({ queryKey })
  }
}

/** 보드 이동 말고 이슈를 바꾸는 일들. 되돌리기 알림까지 맡습니다. */
export function issueActions(queryClient: QueryClient) {
  const refresh = () => refreshIssues(queryClient)

  /** 되돌리기는 7초 안의 어느 때나 눌릴 수 있으므로, 실패를 여기서 알립니다. */
  const undoWith = (work: () => Promise<unknown>) => async () => {
    try {
      await work()
    } catch (error) {
      showError(`되돌리지 못했습니다. ${errorMessage(error)}`)
    } finally {
      refresh()
    }
  }

  function offerStateUndo(saved: Issue, previous: State) {
    showUndo(
      `${saved.key}: '${saved.state.name}'(으)로 바꿨습니다.`,
      undoWith(async () => {
        const latest = await fetchIssue(saved.id)
        storeIssue(queryClient, await patchIssue(saved.id, latest.version, { stateId: previous.id }))
      }),
    )
  }

  async function sendGroups(groups: BulkGroup[]) {
    for (const { ids, set } of groups) {
      for (let start = 0; start < ids.length; start += MAX_BULK) {
        await unwrap(api.POST('/api/v1/issues/bulk', { body: { ids: ids.slice(start, start + MAX_BULK), set } }))
      }
    }
  }

  return {
    offerStateUndo,

    async changeState(issue: Issue, to: State): Promise<boolean> {
      try {
        const saved = await patchIssue(issue.id, issue.version, { stateId: to.id })
        storeIssue(queryClient, saved)
        offerStateUndo(saved, issue.state)
        return true
      } catch (error) {
        showError(`${issue.key} 을(를) 바꾸지 못했습니다. ${errorMessage(error)}`)
        return false
      } finally {
        refresh()
      }
    },

    /** 되돌리면 같은 내용으로 다시 만들므로 번호가 새로 붙습니다(docs/API.md). */
    async remove(issues: Issue[]): Promise<boolean> {
      const removed: Issue[] = []
      let failure: unknown
      try {
        for (const issue of issues) {
          await unwrap(
            api.DELETE('/api/v1/issues/{idOrKey}', { params: { path: { idOrKey: issue.id } } }),
          )
          removed.push(issue)
        }
      } catch (error) {
        failure = error
      }
      if (removed.length > 0) {
        const name = removed.length === 1 ? removed[0].key : `이슈 ${removed.length}개`
        showUndo(
          `${name} 을(를) 삭제했습니다.`,
          undoWith(async () => {
            for (const issue of removed) await recreate(issue)
          }),
        )
      }
      if (failure) showError(`삭제하지 못했습니다. ${errorMessage(failure)}`)
      refresh()
      return !failure
    },

    async changeAll(issues: Issue[], change: BulkChange, projects: Project[]): Promise<boolean> {
      const { groups, undo, skipped } = planBulk(issues, change, projects)
      if (skipped > 0) showInfo(`그 상태가 없는 프로젝트의 이슈 ${skipped}개는 건너뛰었습니다.`)
      if (groups.length === 0) return true
      try {
        await sendGroups(groups)
        const count = groups.reduce((sum, group) => sum + group.ids.length, 0)
        showUndo(
          `이슈 ${count}개를 바꿨습니다.`,
          undoWith(() => sendGroups(undo)),
        )
        return true
      } catch (error) {
        showError(`바꾸지 못했습니다. ${errorMessage(error)}`)
        return false
      } finally {
        refresh()
      }
    },
  }
}

export function useIssueActions() {
  const queryClient = useQueryClient()
  return useMemo(() => issueActions(queryClient), [queryClient])
}

function recreate({ projectId, title, description, state, priority, dueDate, tags }: Issue) {
  return unwrap(
    api.POST('/api/v1/projects/{projectId}/issues', {
      params: { path: { projectId } },
      body: { title, description, stateId: state.id, priority, dueDate: dueDate ?? undefined, tags },
    }),
  )
}

/** 실제로 바뀌는 이슈만 골라, 보낼 요청과 그것을 되돌릴 요청을 만듭니다. */
export function planBulk(issues: Issue[], change: BulkChange, projects: Project[]) {
  const groups = new Map<string, BulkGroup>()
  const undo = new Map<string, BulkGroup>()
  let skipped = 0
  const add = (to: Map<string, BulkGroup>, id: string, set: BulkSet) => {
    const key = JSON.stringify(set)
    const group = to.get(key) ?? { ids: [], set }
    group.ids.push(id)
    to.set(key, group)
  }

  for (const issue of issues) {
    switch (change.type) {
      case 'state': {
        const states = projects.find((project) => project.id === issue.projectId)?.states
        const state = states?.find((item) => item.name === change.name)
        if (!state) skipped++
        else if (state.id !== issue.state.id) {
          add(groups, issue.id, { stateId: state.id })
          add(undo, issue.id, { stateId: issue.state.id })
        }
        break
      }
      case 'priority':
        if (issue.priority === change.priority) break
        add(groups, issue.id, { priority: change.priority })
        add(undo, issue.id, { priority: issue.priority })
        break
      case 'addTag':
      case 'removeTag': {
        const isAdding = change.type === 'addTag'
        // 대소문자만 다르면 같은 태그입니다.
        const has = issue.tags.some((tag) => tag.toLowerCase() === change.tag.toLowerCase())
        if (has === isAdding) break
        const tags = [change.tag]
        add(groups, issue.id, isAdding ? { addTags: tags } : { removeTags: tags })
        add(undo, issue.id, isAdding ? { removeTags: tags } : { addTags: tags })
      }
    }
  }
  return { groups: [...groups.values()], undo: [...undo.values()], skipped }
}
