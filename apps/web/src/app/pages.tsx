import type { ReactNode } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { Board } from '../features/board/Board'
import { columnsOf } from '../features/board/useBoard'
import { readFilter } from '../features/issue/filter'
import { QuickAdd } from '../features/issue/QuickAdd'
import { Toolbar } from '../features/issue/Toolbar'
import { IssueList } from '../features/list/IssueList'
import { FirstProject } from '../features/projects/FirstProject'
import { ProjectHeader } from '../features/projects/ProjectHeader'
import { type Project, useProjects } from '../features/projects/useProjects'
import { Today } from '../features/today/Today'
import { ButtonLink } from '../shared/Button'
import { Message } from '../shared/Message'

/** 모든 프로젝트를 다루는 화면. 프로젝트가 하나도 없으면 만들기로 안내합니다. */
function AllProjects({ title, children }: { title: string; children: (projects: Project[]) => ReactNode }) {
  const projects = useProjects()
  return (
    <>
      <title>{`${title} · MyTrack`}</title>
      <h1>{title}</h1>
      {projects.isError && !projects.data && (
        <Message onRetry={() => projects.refetch()}>프로젝트를 불러오지 못했습니다.</Message>
      )}
      {projects.data?.length === 0 && <FirstProject />}
      {projects.data && projects.data.length > 0 && children(projects.data)}
    </>
  )
}

export function TodayPage() {
  return (
    <AllProjects title="오늘">
      {(projects) => (
        <>
          <QuickAdd projects={projects} />
          <Today projects={projects} />
        </>
      )}
    </AllProjects>
  )
}

export function AllBoardPage() {
  return (
    <AllProjects title="모든 프로젝트">
      {(projects) => <BoardView basePath="/all" projects={projects} />}
    </AllProjects>
  )
}

export function AllListPage() {
  return (
    <AllProjects title="모든 프로젝트">
      {(projects) => <ListView basePath="/all" projects={projects} />}
    </AllProjects>
  )
}

function ProjectPage({ children }: { children: (project: Project) => ReactNode }) {
  const project = useOutletContext<Project>()
  return (
    <>
      <title>{`${project.name} · MyTrack`}</title>
      <ProjectHeader project={project}>
        <ButtonLink variant="secondary" to={`/p/${project.key}/settings`}>
          설정
        </ButtonLink>
      </ProjectHeader>
      {children(project)}
    </>
  )
}

export function ProjectBoardPage() {
  return (
    <ProjectPage>
      {(project) => (
        <BoardView key={project.id} basePath={`/p/${project.key}`} projects={[project]} projectId={project.id} />
      )}
    </ProjectPage>
  )
}

export function ProjectListPage() {
  return (
    <ProjectPage>
      {(project) => (
        <ListView key={project.id} basePath={`/p/${project.key}`} projects={[project]} projectId={project.id} />
      )}
    </ProjectPage>
  )
}

type ViewProps = { basePath: string; projects: Project[]; projectId?: string }

function BoardView({ basePath, projects, projectId }: ViewProps) {
  const [params] = useSearchParams()
  const { q, priority, due, tag } = readFilter(params)
  return (
    <>
      <Toolbar basePath={basePath} />
      <QuickAdd projects={projects} autoFocus={isEmpty(projects)} />
      <Board projects={projects} scope={{ projectId, q, priority, due, tag }} />
    </>
  )
}

function ListView({ basePath, projects, projectId }: ViewProps) {
  const [params] = useSearchParams()
  return (
    <>
      <Toolbar basePath={basePath} stateNames={columnsOf(projects).map((column) => column.name)} />
      <QuickAdd projects={projects} autoFocus={isEmpty(projects)} />
      <IssueList projects={projects} projectId={projectId} filter={readFilter(params)} />
    </>
  )
}

const isEmpty = (projects: Project[]) => projects.every((project) => project.issueCount === 0)

export function NotFoundPage() {
  return <Message>없는 주소입니다.</Message>
}
