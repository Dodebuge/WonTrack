import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '../../api/client'
import type { components } from '../../api/schema'

export type Project = components['schemas']['ProjectResponse']

export function useProjects({ archived = false, enabled = true } = {}) {
  return useQuery({
    queryKey: ['projects', { archived }],
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/projects', { params: { query: { archived } }, signal })),
    select: (data) => data.items,
    enabled,
  })
}
