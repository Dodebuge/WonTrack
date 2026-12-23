import { type ComponentProps, useContext } from 'react'
import { DueDate, Priority, ProjectDot, Tags } from '../issue/IssueMeta'
import type { Issue } from '../issue/issue'
import { IssueLink } from '../issue/IssueLink'
import { OpenIssueContext } from '../issue/openIssue'
import type { Project } from '../projects/useProjects'
import styles from './IssueCard.module.css'

type Props = ComponentProps<'article'> & {
  issue: Issue
  today: string
  /** 여러 프로젝트가 섞인 보드에서만 넘기며, 색 점을 보여줍니다. */
  project?: Project
  /** 끌려 올라온 모습 */
  isLifted?: boolean
}

export function IssueCard({ issue, today, project, isLifted, children, ...props }: Props) {
  const isOpen = useContext(OpenIssueContext) === issue.key
  return (
    <article
      className={styles.card}
      data-lifted={isLifted || undefined}
      data-open={isOpen || undefined}
      {...props}
    >
      <p className={styles.key}>
        {project && <ProjectDot name={project.name} color={project.color} />}
        {issue.key}
      </p>
      <p className={styles.title} title={issue.title}>
        {/* 키보드로는 카드에서 Enter 로 엽니다. */}
        <IssueLink issueKey={issue.key} tabIndex={-1}>
          {issue.title}
        </IssueLink>
      </p>
      <Tags tags={issue.tags} />
      <p className={styles.meta}>
        <Priority value={issue.priority} />
        <DueDate issue={issue} today={today} />
      </p>
      {children}
    </article>
  )
}
