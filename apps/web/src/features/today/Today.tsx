import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api, unwrap } from '../../api/client'
import { Message } from '../../shared/Message'
import { useToday } from '../auth/useToday'
import type { Issue } from '../issue/issue'
import { useIssueActions } from '../issue/issueActions'
import { DueDate, Priority, ProjectDot, Tags } from '../issue/IssueMeta'
import { IssueLink } from '../issue/IssueLink'
import { useOpenIssue } from '../issue/openIssue'
import type { Project } from '../projects/useProjects'
import styles from './Today.module.css'

const GROUPS = [
  { key: 'overdue', title: '기한 지남' },
  { key: 'dueToday', title: '오늘 마감' },
  { key: 'dueThisWeek', title: '이번 주 마감' },
  { key: 'urgentNoDue', title: '긴급 (마감 없음)' },
] as const

export function Today({ projects }: { projects: Project[] }) {
  const today = useQuery({
    queryKey: ['issues', 'today'],
    queryFn: ({ signal }) => unwrap(api.GET('/api/v1/today', { signal })),
  })
  /** 방금 완료해서 새로 읽기 전까지 숨길 이슈와 그때의 버전 */
  const [completed, setCompleted] = useState<ReadonlyMap<string, number>>(new Map())

  if (today.isError && !today.data) {
    return <Message onRetry={() => today.refetch()}>오늘 할 일을 불러오지 못했습니다.</Message>
  }
  if (!today.data) return null

  // 되돌리면 버전이 올라가 있으므로 다시 보입니다.
  const isShown = (issue: Issue) => issue.version > (completed.get(issue.id) ?? 0)
  const groups = GROUPS.map(({ key, title }) => ({ key, title, issues: today.data[key].filter(isShown) })).filter(
    (group) => group.issues.length > 0,
  )
  if (groups.length === 0) return <Message>오늘 할 일이 없습니다.</Message>

  const hide = (issue: Issue) => setCompleted((current) => new Map(current).set(issue.id, issue.version))
  const show = (issue: Issue) =>
    setCompleted((current) => {
      const next = new Map(current)
      next.delete(issue.id)
      return next
    })
  return (
    <div data-card-group>
      {groups.map((group) => (
        <section key={group.key} className={styles.group}>
          <h2>
            {group.title} <span>{group.issues.length}</span>
          </h2>
          <ul>
            {group.issues.map((issue) => (
              <Row
                key={issue.id}
                issue={issue}
                project={projects.find((project) => project.id === issue.projectId)}
                onHide={hide}
                onShow={show}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

type RowProps = {
  issue: Issue
  project?: Project
  onHide: (issue: Issue) => void
  onShow: (issue: Issue) => void
}

function Row({ issue, project, onHide, onShow }: RowProps) {
  const today = useToday()
  const actions = useIssueActions()
  const openIssue = useOpenIssue()
  const done = project?.states.find((state) => state.isResolved)

  async function complete() {
    if (!done) return
    onHide(issue)
    if (!(await actions.changeState(issue, done))) onShow(issue)
  }

  return (
    <li
      className={styles.row}
      tabIndex={0}
      data-issue-card={issue.key}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) openIssue(issue.key)
      }}
    >
      <button type="button" className={styles.check} disabled={!done} onClick={complete} aria-label={`${issue.key} 완료`}>
        <span />
      </button>
      <span className={styles.key}>
        {project && <ProjectDot name={project.name} color={project.color} />}
        {issue.key}
      </span>
      <IssueLink issueKey={issue.key} className={styles.title}>
        {issue.title}
      </IssueLink>
      <Tags tags={issue.tags} />
      <Priority value={issue.priority} />
      <DueDate issue={issue} today={today} />
    </li>
  )
}
