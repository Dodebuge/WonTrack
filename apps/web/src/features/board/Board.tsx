import { type ReactNode, useId } from 'react'
import { Button } from '../../shared/Button'
import { Message } from '../../shared/Message'
import { useToday } from '../auth/useToday'
import type { Project } from '../projects/useProjects'
import styles from './Board.module.css'
import { IssueCard } from './IssueCard'
import { type BoardColumn, columnsOf, type Issue, useOpenIssues, useResolvedIssues } from './useBoard'

type Props = {
  /** 칸을 정할 프로젝트. `projectId` 가 없으면 모든 프로젝트 보기입니다. */
  projects: Project[]
  projectId?: string
}

export function Board({ projects, projectId }: Props) {
  const open = useOpenIssues(projectId)

  if (open.isError && !open.data) {
    return <Message onRetry={() => open.refetch()}>이슈를 불러오지 못했습니다.</Message>
  }

  const cardProjects = projectId ? undefined : projects
  return (
    <div className={styles.board}>
      {columnsOf(projects).map((column) =>
        column.isResolved ? (
          <ResolvedColumn
            key={`resolved:${column.name}`}
            column={column}
            projectId={projectId}
            cardProjects={cardProjects}
          />
        ) : (
          <Column
            key={`open:${column.name}`}
            name={column.name}
            issues={open.data?.filter((issue) => issue.state.name === column.name)}
            cardProjects={cardProjects}
          />
        ),
      )}
    </div>
  )
}

type ResolvedColumnProps = { column: BoardColumn; projectId?: string; cardProjects?: Project[] }

function ResolvedColumn({ column, projectId, cardProjects }: ResolvedColumnProps) {
  const resolved = useResolvedIssues(column.name, projectId)
  // 이미 보이는 카드를 뒤에서 새로 고치다 실패한 것은 알리지 않습니다.
  const isFailed = resolved.isFetchNextPageError || (resolved.isError && !resolved.data)
  return (
    <Column
      name={column.name}
      issues={resolved.data}
      hasMore={resolved.hasNextPage}
      isFailed={isFailed}
      cardProjects={cardProjects}
    >
      {isFailed && (
        <p className={styles.error} role="alert">
          이슈를 불러오지 못했습니다.
        </p>
      )}
      {(isFailed || resolved.hasNextPage) && (
        <Button
          variant="secondary"
          disabled={resolved.isFetching}
          onClick={() => (resolved.data ? resolved.fetchNextPage() : resolved.refetch())}
        >
          {isFailed ? '다시 시도' : '더 보기'}
        </Button>
      )}
    </Column>
  )
}

type ColumnProps = {
  name: string
  /** 아직 불러오지 못했으면 undefined */
  issues: Issue[] | undefined
  hasMore?: boolean
  isFailed?: boolean
  cardProjects?: Project[]
  children?: ReactNode
}

function Column({ name, issues, hasMore, isFailed, cardProjects, children }: ColumnProps) {
  const titleId = useId()
  const today = useToday()
  return (
    <section className={styles.column} aria-labelledby={titleId}>
      <h2 id={titleId}>
        {name}{' '}
        {issues && (
          <span className={styles.count}>
            {issues.length}
            {hasMore && '+'}
          </span>
        )}
      </h2>
      {!issues && !isFailed && (
        <div className={styles.skeleton} role="status" aria-label="이슈를 불러오는 중">
          <span />
          <span />
        </div>
      )}
      {issues?.length === 0 && <p className={styles.empty}>이슈가 없습니다</p>}
      {issues && issues.length > 0 && (
        <ul className={styles.cards}>
          {issues.map((issue) => (
            <li key={issue.id}>
              <IssueCard
                issue={issue}
                today={today}
                project={cardProjects?.find((project) => project.id === issue.projectId)}
              />
            </li>
          ))}
        </ul>
      )}
      {children}
    </section>
  )
}
