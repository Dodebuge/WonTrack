import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '../../api/client'

export function useTags() {
  return useQuery({
    queryKey: ['tags'],
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/tags', { signal })),
    select: (data) => data.items,
  })
}
