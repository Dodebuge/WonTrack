import { useState } from 'react'
import { Button } from '../../shared/Button'
import fields from '../../shared/fields.module.css'
import { type Issue, PRIORITIES } from '../issue/issue'
import { type BulkChange, useIssueActions } from '../issue/issueActions'
import type { Project } from '../projects/useProjects'
import styles from './IssueList.module.css'

type Props = { selected: Issue[]; projects: Project[]; onClear: () => void }

/** 고른 이슈를 한 번에 바꾸는 띠. */
export function BulkBar({ selected, projects, onClear }: Props) {
  const actions = useIssueActions()
  const [tag, setTag] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const projectIds = new Set(selected.map((issue) => issue.projectId))
  const states = projects.filter((project) => projectIds.has(project.id)).flatMap((project) => project.states)
  const stateNames = [...new Set(states.map((state) => state.name))]

  async function run(work: () => Promise<boolean>) {
    setIsBusy(true)
    const isDone = await work()
    setIsBusy(false)
    return isDone
  }
  const change = (next: BulkChange) => run(() => actions.changeAll(selected, next, projects))

  async function changeTag(type: 'addTag' | 'removeTag') {
    const name = tag.trim().replace(/^#/, '')
    if (name && (await change({ type, tag: name }))) setTag('')
  }

  return (
    <div className={styles.bulk} role="group" aria-label="고른 이슈 바꾸기">
      <strong>{selected.length}개 고름</strong>
      <select
        className={fields.field}
        aria-label="상태 바꾸기"
        disabled={isBusy}
        value=""
        onChange={(event) => void change({ type: 'state', name: event.target.value })}
      >
        <option value="">상태</option>
        {stateNames.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <select
        className={fields.field}
        aria-label="우선순위 바꾸기"
        disabled={isBusy}
        value=""
        onChange={(event) => void change({ type: 'priority', priority: Number(event.target.value) })}
      >
        <option value="">우선순위</option>
        {PRIORITIES.map((label, value) => (
          <option key={label} value={value}>
            {label}
          </option>
        ))}
      </select>
      <input
        className={fields.field}
        aria-label="태그 이름"
        placeholder="태그"
        maxLength={50}
        value={tag}
        onChange={(event) => setTag(event.target.value)}
      />
      <Button variant="secondary" disabled={isBusy || !tag.trim()} onClick={() => changeTag('addTag')}>
        붙이기
      </Button>
      <Button variant="secondary" disabled={isBusy || !tag.trim()} onClick={() => changeTag('removeTag')}>
        빼기
      </Button>
      <Button variant="secondary" disabled={isBusy} onClick={() => run(() => actions.remove(selected))}>
        삭제
      </Button>
      <Button variant="secondary" onClick={onClear}>
        선택 해제
      </Button>
    </div>
  )
}
