import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '../../shared/Button'
import { formatDateTime } from '../../shared/date'
import { Message } from '../../shared/Message'
import { useTimeZone, useToday } from '../auth/useToday'
import { type IssueFilter, isFiltering, NO_FILTER, writeFilter } from '../issue/filter'
import type { Issue } from '../issue/issue'
import { DueDate, Priority, ProjectDot, Tags } from '../issue/IssueMeta'
import { IssueLink } from '../issue/IssueLink'
import { useOpenIssue } from '../issue/openIssue'
import type { Project } from '../projects/useProjects'
import { BulkBar } from './BulkBar'
import styles from './IssueList.module.css'
import { readSort, useIssueList } from './useIssueList'

type Props = { projects: Project[]; projectId?: string; filter: IssueFilter }

export function IssueList({ projects, projectId, filter }: Props) {
  const [params, setParams] = useSearchParams()
  const sort = readSort(params)
  const list = useIssueList({ projectId, ...filter }, sort)
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set())

  if (list.isError && !list.data) {
    return <Message onRetry={() => list.refetch()}>이슈를 불러오지 못했습니다.</Message>
  }
  if (!list.data) return null
  if (list.data.length === 0) {
    return isFiltering(filter) ? (
      <Message
        action={
          <Button onClick={() => setParams((current) => writeFilter(current, NO_FILTER), { replace: true })}>
            필터 지우기
          </Button>
        }
      >
        맞는 이슈가 없습니다.
      </Message>
    ) : (
      <Message>아직 이슈가 없습니다. 위의 빠른 추가에 한 줄로 적어 보세요.</Message>
    )
  }

  const issues = list.data
  // 필터나 삭제로 사라진 줄은 고른 것에서도 빠집니다.
  const selected = issues.filter((issue) => selectedIds.has(issue.id))
  const isAllSelected = selected.length === issues.length

  function toggle(id: string) {
    const next = new Set(selected.map((issue) => issue.id))
    if (!next.delete(id)) next.add(id)
    setSelectedIds(next)
  }

  function sortBy(field: string) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.set('sort', sort === field ? `-${field}` : field)
        return next
      },
      { replace: true },
    )
  }

  const heading = (field: string, label: string) => {
    const isSorted = sort.replace(/^-/, '') === field
    const direction = sort.startsWith('-') ? 'descending' : 'ascending'
    return (
      <th aria-sort={isSorted ? direction : undefined}>
        <button type="button" onClick={() => sortBy(field)}>
          {label}
          <span aria-hidden="true">{isSorted ? (direction === 'ascending' ? ' ▲' : ' ▼') : ''}</span>
        </button>
      </th>
    )
  }

  return (
    <div className={styles.list} data-card-group>
      {selected.length > 0 && (
        <BulkBar selected={selected} projects={projects} onClear={() => setSelectedIds(new Set())} />
      )}
      <table className={styles.table}>
        <thead>
          <tr>
            <th className={styles.check}>
              <label>
                <input
                  type="checkbox"
                  aria-label="모두 고르기"
                  checked={isAllSelected}
                  ref={(element) => {
                    if (element) element.indeterminate = selected.length > 0 && !isAllSelected
                  }}
                  onChange={() => setSelectedIds(new Set(isAllSelected ? [] : issues.map((issue) => issue.id)))}
                />
              </label>
            </th>
            {heading('created', '키')}
            <th>제목</th>
            <th>상태</th>
            {heading('priority', '우선순위')}
            {heading('due', '마감')}
            <th>태그</th>
            {heading('updated', '수정')}
            {!projectId && <th>프로젝트</th>}
          </tr>
        </thead>
        <tbody>
          {issues.map((issue) => (
            <Row
              key={issue.id}
              issue={issue}
              project={projectId ? undefined : projects.find((item) => item.id === issue.projectId)}
              hasProjectColumn={!projectId}
              isSelected={selectedIds.has(issue.id)}
              onToggle={() => toggle(issue.id)}
            />
          ))}
        </tbody>
      </table>
      {list.hasNextPage && (
        <Button variant="secondary" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          더 보기
        </Button>
      )}
      {list.isFetchNextPageError && <p role="alert">더 불러오지 못했습니다. 다시 눌러 주세요.</p>}
    </div>
  )
}

type RowProps = {
  issue: Issue
  project?: Project
  hasProjectColumn: boolean
  isSelected: boolean
  onToggle: () => void
}

function Row({ issue, project, hasProjectColumn, isSelected, onToggle }: RowProps) {
  const today = useToday()
  const timeZone = useTimeZone()
  const openIssue = useOpenIssue()
  return (
    <tr
      tabIndex={0}
      data-issue-card={issue.key}
      data-selected={isSelected || undefined}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'Enter') openIssue(issue.key)
        if (event.key === ' ') {
          event.preventDefault()
          onToggle()
        }
      }}
    >
      <td className={styles.check}>
        <label>
          <input type="checkbox" aria-label={`${issue.key} 고르기`} checked={isSelected} onChange={onToggle} />
        </label>
      </td>
      <td className={styles.key}>{issue.key}</td>
      <td className={styles.title}>
        <IssueLink issueKey={issue.key}>{issue.title}</IssueLink>
      </td>
      <td className={styles.state}>{issue.state.name}</td>
      <td>
        <Priority value={issue.priority} />
      </td>
      <td>
        <DueDate issue={issue} today={today} />
      </td>
      <td>
        <Tags tags={issue.tags} />
      </td>
      <td className={styles.updated}>{formatDateTime(issue.updatedAt, timeZone, today)}</td>
      {hasProjectColumn && (
        <td className={styles.project}>
          {project && (
            <>
              <ProjectDot name="" color={project.color} /> {project.name}
            </>
          )}
        </td>
      )}
    </tr>
  )
}
