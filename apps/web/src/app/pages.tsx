import { useParams } from 'react-router'
import { useProjects } from '../features/projects/useProjects'
import { Message } from '../shared/Message'

export function TodayPage() {
  return (
    <>
      <title>오늘 · MyTrack</title>
      <h1>오늘</h1>
      <Message>오늘 할 일 화면은 아직 준비 중입니다.</Message>
    </>
  )
}

export function AllProjectsPage() {
  return (
    <>
      <title>모든 프로젝트 · MyTrack</title>
      <h1>모든 프로젝트</h1>
      <Message>보드는 아직 준비 중입니다.</Message>
    </>
  )
}

export function ProjectPage() {
  const { projectKey } = useParams()
  const active = useProjects()
  const inActive = active.data?.find((project) => project.key === projectKey)
  const archived = useProjects({ archived: true, enabled: active.isSuccess && !inActive })
  const project = inActive ?? archived.data?.find((item) => item.key === projectKey)

  if (project) {
    return (
      <>
        <title>{`${project.name} · MyTrack`}</title>
        <h1>
          {project.name} <small>{project.key}</small>
        </h1>
        <Message>보드는 아직 준비 중입니다.</Message>
      </>
    )
  }
  if (active.isError || archived.isError) {
    return (
      <Message onRetry={() => (active.isError ? active.refetch() : archived.refetch())}>
        프로젝트를 불러오지 못했습니다.
      </Message>
    )
  }
  return archived.isSuccess ? <Message>{projectKey} 프로젝트를 찾을 수 없습니다.</Message> : null
}

export function NotFoundPage() {
  return <Message>없는 주소입니다.</Message>
}
