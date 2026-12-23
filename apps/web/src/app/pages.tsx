import { useOutletContext } from 'react-router'
import { Board } from '../features/board/Board'
import { FirstProject } from '../features/projects/FirstProject'
import { ProjectHeader } from '../features/projects/ProjectHeader'
import { type Project, useProjects } from '../features/projects/useProjects'
import { ButtonLink } from '../shared/Button'
import { Message } from '../shared/Message'

export function TodayPage() {
  const projects = useProjects()
  return (
    <>
      <title>오늘 · MyTrack</title>
      <h1>오늘</h1>
      {projects.data?.length === 0 ? (
        <FirstProject />
      ) : (
        <Message>오늘 할 일 화면은 아직 준비 중입니다.</Message>
      )}
    </>
  )
}

export function AllProjectsPage() {
  const projects = useProjects()
  return (
    <>
      <title>모든 프로젝트 · MyTrack</title>
      <h1>모든 프로젝트</h1>
      {projects.isError && !projects.data && (
        <Message onRetry={() => projects.refetch()}>프로젝트를 불러오지 못했습니다.</Message>
      )}
      {projects.data?.length === 0 && <FirstProject />}
      {projects.data && projects.data.length > 0 && <Board projects={projects.data} />}
    </>
  )
}

export function ProjectBoardPage() {
  const project = useOutletContext<Project>()
  return (
    <>
      <title>{`${project.name} · MyTrack`}</title>
      <ProjectHeader project={project}>
        <ButtonLink variant="secondary" to={`/p/${project.key}/settings`}>
          설정
        </ButtonLink>
      </ProjectHeader>
      <Board projects={[project]} projectId={project.id} />
    </>
  )
}

export function NotFoundPage() {
  return <Message>없는 주소입니다.</Message>
}
