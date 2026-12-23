import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '../api/client'

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // 4xx 는 다시 보내도 같으므로 네트워크와 서버 오류만 두 번 더 시도합니다.
        retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status < 500),
      },
      // 오프라인이면 기다렸다 보내지 않고 바로 실패해, 바뀐 값을 되돌리고 알립니다.
      mutations: { networkMode: 'always' },
    },
  })
}
