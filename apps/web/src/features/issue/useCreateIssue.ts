import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { api, unwrap } from '../../api/client'
import { refreshIssues } from './issueActions'
import type { QuickAdd } from './quickAdd'

/** 응답만 잃어버린 요청을 같은 내용으로 다시 보내도 두 개가 생기지 않게, 성공할 때까지 같은 키를 씁니다. */
function useIdempotencyKey() {
  const last = useRef({ content: '', key: '' })
  return {
    keyFor(body: unknown) {
      const content = JSON.stringify(body)
      if (last.current.content !== content) last.current = { content, key: crypto.randomUUID() }
      return { 'Idempotency-Key': last.current.key }
    },
    reset() {
      last.current = { content: '', key: '' }
    },
  }
}

/** 한 줄을 서버가 해석해 첫 번째 상태에 만듭니다. */
export function useQuickAdd() {
  const queryClient = useQueryClient()
  const idempotency = useIdempotencyKey()
  return useMutation({
    mutationFn: (body: { projectId: string; text: string }) =>
      unwrap(api.POST('/api/v1/issues/quick', { params: { header: idempotency.keyFor(body) }, body })),
    onSuccess: () => {
      idempotency.reset()
      refreshIssues(queryClient)
    },
  })
}

/** 정한 상태에 만듭니다. 빠른 추가 API 는 상태를 받지 않으므로 해석한 값을 보냅니다. */
export function useCreateIssue() {
  const queryClient = useQueryClient()
  const idempotency = useIdempotencyKey()
  return useMutation({
    mutationFn: ({ projectId, ...body }: QuickAdd & { projectId: string; stateId: string }) =>
      unwrap(
        api.POST('/api/v1/projects/{projectId}/issues', {
          params: { path: { projectId }, header: idempotency.keyFor({ projectId, ...body }) },
          body,
        }),
      ),
    onSuccess: () => {
      idempotency.reset()
      refreshIssues(queryClient)
    },
  })
}
