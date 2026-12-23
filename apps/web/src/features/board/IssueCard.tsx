import type { ComponentProps } from 'react'
import { describeDue } from '../../shared/date'
import type { Project } from '../projects/useProjects'
import styles from './IssueCard.module.css'
import type { Issue } from './useBoard'

const PRIORITIES = [
  { label: '긴급', className: styles.urgent },
  { label: '높음', className: styles.high },
  { label: '보통', className: styles.normal },
  { label: '낮음', className: styles.low },
]

type Props = ComponentProps<'article'> & {
  issue: Issue
  today: string
  /** 여러 프로젝트가 섞인 보드에서만 넘기며, 색 점을 보여줍니다. */
  project?: Project
  /** 끌려 올라온 모습 */
  isLifted?: boolean
}

export function IssueCard({ issue, today, project, isLifted, children, ...props }: Props) {
  const priority = PRIORITIES[issue.priority]
  const due = issue.dueDate ? describeDue(issue.dueDate, today, issue.state.isResolved) : null
  return (
    <article className={styles.card} data-lifted={isLifted || undefined} {...props}>
      <p className={styles.key}>
        {project && (
          <span
            className={styles.project}
            style={{ background: project.color }}
            role="img"
            aria-label={project.name}
            title={project.name}
          />
        )}
        {issue.key}
      </p>
      <p className={styles.title} title={issue.title}>
        {issue.title}
      </p>
      {issue.tags.length > 0 && (
        <ul className={styles.tags} aria-label="태그">
          {issue.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      )}
      <p className={styles.meta}>
        <span className={`${styles.priority} ${priority.className}`}>{priority.label}</span>
        {due && issue.dueDate && (
          <time className={styles[due.tone]} dateTime={issue.dueDate} title={issue.dueDate}>
            {due.label}
          </time>
        )}
      </p>
      {children}
    </article>
  )
}
