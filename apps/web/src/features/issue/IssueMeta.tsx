import { describeDue } from '../../shared/date'
import fields from '../../shared/fields.module.css'
import styles from './IssueMeta.module.css'
import { type Issue, PRIORITIES } from './issue'

const PRIORITY_CLASSES = [styles.urgent, styles.high, styles.normal, styles.low]

export function Priority({ value }: { value: number }) {
  return <span className={`${styles.priority} ${PRIORITY_CLASSES[value]}`}>{PRIORITIES[value]}</span>
}

export function DueDate({ issue, today }: { issue: Issue; today: string }) {
  if (!issue.dueDate) return null
  const due = describeDue(issue.dueDate, today, issue.state.isResolved)
  return (
    <time className={`${styles.due} ${styles[due.tone]}`} dateTime={issue.dueDate} title={issue.dueDate}>
      {due.label}
    </time>
  )
}

export function Tags({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null
  return (
    <ul className={styles.tags} aria-label="태그">
      {tags.map((tag) => (
        <li key={tag} className={fields.chip}>
          {tag}
        </li>
      ))}
    </ul>
  )
}

export function ProjectDot({ name, color }: { name: string; color: string }) {
  return (
    <span className={styles.project} style={{ background: color }} role="img" aria-label={name} title={name} />
  )
}
