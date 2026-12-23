import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from '../../api/client'
import type { components } from '../../api/schema'

type Schemas = components['schemas']
export type Project = Schemas['ProjectResponse']

const projectsKey = (archived: boolean) => ['projects', { archived }] as const

export function useProjects({ archived = false, enabled = true } = {}) {
  return useQuery({
    queryKey: projectsKey(archived),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/api/v1/projects', { params: { query: { archived } }, signal })),
    select: (data) => data.items,
    enabled,
  })
}

/** 서버가 돌려준 프로젝트를 두 목록에 바로 반영해, 키나 보관 여부가 바뀐 직후에도 화면이 끊기지 않게 합니다. */
async function applyProject(queryClient: QueryClient, project: Project) {
  // 먼저 보낸 목록 요청이 늦게 와서 옛 값으로 덮지 않게 합니다.
  await queryClient.cancelQueries({ queryKey: ['projects'] })
  for (const archived of [false, true]) {
    queryClient.setQueryData<Schemas['ProjectListResponse']>(projectsKey(archived), (old) => {
      if (!old) return old
      if ((project.archivedAt !== null) !== archived) {
        return { items: old.items.filter((item) => item.id !== project.id) }
      }
      return old.items.some((item) => item.id === project.id)
        ? { items: old.items.map((item) => (item.id === project.id ? project : item)) }
        : { items: [...old.items, project] }
    })
  }
  void queryClient.invalidateQueries({ queryKey: ['projects'] })
  // 이슈 키의 앞부분과, 모든 프로젝트 보드에 나오는 이슈가 달라집니다.
  void queryClient.invalidateQueries({ queryKey: ['issues'] })
}

export function useCreateProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: Schemas['CreateProjectRequest']) => unwrap(api.POST('/api/v1/projects', { body })),
    onSuccess: (project) => applyProject(queryClient, project),
  })
}

export function useUpdateProject(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: Schemas['UpdateProjectRequest']) =>
      unwrap(api.PATCH('/api/v1/projects/{id}', { params: { path: { id } }, body })),
    onSuccess: (project) => applyProject(queryClient, project),
  })
}

export function useArchiveProject(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (archived: boolean) => {
      const params = { path: { id } }
      return unwrap(
        archived
          ? api.POST('/api/v1/projects/{id}/archive', { params })
          : api.POST('/api/v1/projects/{id}/unarchive', { params }),
      )
    },
    onSuccess: (project) => applyProject(queryClient, project),
  })
}

export function useDeleteProject(id: string) {
  return useMutation({
    mutationFn: (confirm: boolean) =>
      unwrap(api.DELETE('/api/v1/projects/{id}', { params: { path: { id }, query: { confirm } } })),
  })
}

export const fetchProject = (id: string) =>
  unwrap(api.GET('/api/v1/projects/{id}', { params: { path: { id } } }))
