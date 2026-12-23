import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '../../api/client'
import { dateIn } from '../../shared/date'

/** 사용자 시간대의 오늘. 시간대를 아직 모르면 브라우저의 시간대로 봅니다. */
export function useToday(): string {
  const me = useQuery({
    queryKey: ['me'],
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/me', { signal })),
    staleTime: Infinity,
  })
  return dateIn(me.data?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone)
}
