import { useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, type ReactNode, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { Button } from '../../shared/Button'
import { formatDateTime } from '../../shared/date'
import fields from '../../shared/fields.module.css'
import { Message } from '../../shared/Message'
import { showError } from '../../shared/toast'
import { useTimeZone, useToday } from '../auth/useToday'
import { type Project, useProjects } from '../projects/useProjects'
import { ProjectDot } from './IssueMeta'
import styles from './IssuePanel.module.css'
import { type Issue, PRIORITIES } from './issue'
import { fetchIssue, issueDetailKey, patchIssue, refreshIssues, storeIssue, useIssueActions } from './issueActions'
import { createIssueEditor, type EditorProblem, type IssueEditor } from './issueEditor'
import { TagInput } from './TagInput'

const Markdown = lazy(() => import('./Markdown'))

type Props = { issueKey: string; onClose: () => void }

export function IssuePanel({ issueKey, onClose }: Props) {
  const issue = useQuery({
    queryKey: issueDetailKey(issueKey),
    queryFn: ({ signal }) => fetchIssue(issueKey, signal),
  })
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    panelRef.current?.focus()
    return () => {
      // 닫으면 보던 카드로 초점을 돌려줍니다.
      document.querySelector<HTMLElement>(`[data-issue-card="${CSS.escape(issueKey)}"]`)?.focus()
    }
  }, [issueKey])

  const isMissing = issue.error instanceof ApiError && issue.error.status === 404
  return (
    <aside ref={panelRef} className={styles.panel} tabIndex={-1} aria-label={`이슈 ${issueKey}`}>
      <header className={styles.top}>
        <span className={styles.key}>{issueKey}</span>
        <button type="button" className={styles.close} onClick={onClose} aria-label="닫기">
          ×
        </button>
      </header>
      {issue.data && !isMissing && <Editor key={issue.data.id} issue={issue.data} onClose={onClose} />}
      {isMissing && <Message>{issueKey} 이슈를 찾을 수 없습니다.</Message>}
      {issue.isError && !issue.data && !isMissing && (
        <Message onRetry={() => issue.refetch()}>이슈를 불러오지 못했습니다.</Message>
      )}
    </aside>
  )
}

function useEditor(issue: Issue): IssueEditor {
  const queryClient = useQueryClient()
  const actions = useIssueActions()
  const [editor] = useState(() =>
    createIssueEditor({
      issue,
      patch: ({ id, version }, changes) => patchIssue(id, version, changes),
      fetchLatest: (id) => fetchIssue(id),
      isConflict: (error) => error instanceof ApiError && error.status === 409,
      onSaved: (saved, before) => {
        storeIssue(queryClient, saved)
        refreshIssues(queryClient)
        if (saved.state.id !== before.state.id) actions.offerStateUndo(saved, before.state)
      },
      onReverted: (error) => showError(`${issue.key} 을(를) 저장하지 못했습니다. ${errorMessage(error)}`),
    }),
  )

  useEffect(() => editor.receive(issue), [editor, issue])

  useEffect(() => {
    const flush = () => void editor.save()
    const warn = (event: BeforeUnloadEvent) => {
      if (!editor.hasUnsaved()) return
      flush()
      event.preventDefault()
    }
    // 휴대폰에서는 앱을 바꾸면 그대로 닫힐 수 있으므로 가려질 때 바로 저장합니다.
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('beforeunload', warn)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      window.removeEventListener('beforeunload', warn)
      flush()
    }
  }, [editor])

  return editor
}

function Editor({ issue: loaded, onClose }: { issue: Issue; onClose: () => void }) {
  const editor = useEditor(loaded)
  const { issue, draft, problem } = useSyncExternalStore(editor.subscribe, editor.getState)
  const active = useProjects()
  const isActive = active.data?.some((item) => item.id === issue.projectId)
  const archived = useProjects({ archived: true, enabled: active.isSuccess && !isActive })
  const project = [...(active.data ?? []), ...(archived.data ?? [])].find((item) => item.id === issue.projectId)
  const actions = useIssueActions()
  const timeZone = useTimeZone()
  const today = useToday()
  const title = draft.title ?? issue.title

  return (
    <div className={styles.body}>
      <title>{`${issue.key} ${issue.title} · MyTrack`}</title>
      {problem && <Problem problem={problem} editor={editor} />}
      <textarea
        className={styles.title}
        aria-label="제목"
        rows={1}
        maxLength={200}
        value={title}
        aria-invalid={!title.trim()}
        onChange={(event) => editor.change({ title: event.target.value.replace(/\n/g, ' ') })}
        onBlur={() => void editor.blur()}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
          event.preventDefault()
          event.currentTarget.blur()
        }}
      />
      <Properties editor={editor} issue={issue} project={project} />
      <Description
        text={draft.description ?? issue.description}
        onChange={(description) => editor.change({ description })}
        onBlur={() => void editor.blur()}
      />
      <footer className={styles.footer}>
        <p>
          만든 때 {formatDateTime(issue.createdAt, timeZone, today)}
          <br />
          고친 때 {formatDateTime(issue.updatedAt, timeZone, today)}
        </p>
        <Button
          variant="secondary"
          onClick={async () => {
            // 쓰던 글까지 저장해야 되돌릴 때 그대로 살아납니다.
            await editor.save()
            if (await actions.remove([editor.getState().issue])) onClose()
          }}
        >
          삭제
        </Button>
      </footer>
    </div>
  )
}

function Properties({ editor, issue, project }: { editor: IssueEditor; issue: Issue; project?: Project }) {
  const { draft } = editor.getState()
  // 프로젝트를 아직 못 불러왔어도 지금 상태는 보여줍니다.
  const states = project?.states ?? [issue.state]
  return (
    <div className={styles.properties}>
      <Property label="상태">
        <select
          className={fields.field}
          value={draft.stateId ?? issue.state.id}
          onChange={(event) => editor.change({ stateId: event.target.value })}
        >
          {states.map((state) => (
            <option key={state.id} value={state.id}>
              {state.name}
            </option>
          ))}
        </select>
      </Property>
      <Property label="우선순위">
        <select
          className={fields.field}
          value={draft.priority ?? issue.priority}
          onChange={(event) => editor.change({ priority: Number(event.target.value) })}
        >
          {PRIORITIES.map((label, value) => (
            <option key={label} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Property>
      <Property label="마감">
        <DueInput
          value={draft.dueDate === undefined ? issue.dueDate : draft.dueDate}
          onChange={(dueDate) => editor.change({ dueDate })}
        />
      </Property>
      <div className={styles.property}>
        <span>프로젝트</span>
        <span className={styles.project}>
          {project && <ProjectDot name="" color={project.color} />}
          {project?.name}
        </span>
      </div>
      <div className={`${styles.property} ${styles.wide}`}>
        <span>태그</span>
        <TagInput tags={draft.tags ?? issue.tags} onChange={(tags) => editor.change({ tags })} />
      </div>
    </div>
  )
}

function Property({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className={styles.property}>
      <span>{label}</span>
      {children}
    </label>
  )
}

/** 날짜를 자판으로 치는 동안에는 `0002-01-01` 같은 값이 지나가므로 입력을 마쳤을 때 저장합니다. */
function DueInput({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  const commit = (next: string | null) => {
    setTyped(null)
    if (next !== null && (next || null) !== value) onChange(next || null)
  }
  return (
    <input
      type="date"
      className={fields.field}
      min="1900-01-01"
      max="9999-12-31"
      value={typed ?? value ?? ''}
      onChange={(event) => {
        const next = event.target.value
        // 달력에서 고르거나 지운 것은 바로, 자판으로 치는 연도는 다 친 뒤에.
        if (next === '' ? !event.target.validity.badInput : next >= '1900') commit(next)
        else setTyped(next)
      }}
      onBlur={() => setTyped(null)}
    />
  )
}

type DescriptionProps = { text: string; onChange: (text: string) => void; onBlur: () => void }

function Description({ text, onChange, onBlur }: DescriptionProps) {
  const [isEditing, setIsEditing] = useState(text === '')
  return (
    <section className={styles.description}>
      <div className={styles.tabs} role="group" aria-label="설명 보기">
        <button type="button" aria-pressed={isEditing} onClick={() => setIsEditing(true)}>
          편집
        </button>
        <button type="button" aria-pressed={!isEditing} onClick={() => setIsEditing(false)}>
          미리보기
        </button>
      </div>
      {isEditing ? (
        <textarea
          className={fields.field}
          aria-label="설명"
          placeholder="설명 (마크다운)"
          rows={8}
          value={text}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
      ) : (
        <div className={styles.markdown}>
          {text ? (
            <Suspense fallback={<p>{text}</p>}>
              <Markdown text={text} />
            </Suspense>
          ) : (
            <p className={styles.muted}>설명이 없습니다.</p>
          )}
        </div>
      )}
    </section>
  )
}

function Problem({ problem, editor }: { problem: EditorProblem; editor: IssueEditor }) {
  if (problem.type === 'failed') {
    return (
      <div className={styles.problem} role="alert">
        <p>저장하지 못했습니다. {errorMessage(problem.error)}</p>
        <Button variant="secondary" onClick={() => void editor.save()}>
          다시 저장
        </Button>
      </div>
    )
  }
  return (
    <div className={styles.problem} role="alert">
      <p>다른 곳에서 바뀌었습니다. 최신 내용을 다시 불러왔습니다.</p>
      {problem.title !== undefined && <Mine label="내가 쓴 제목" text={problem.title} />}
      {problem.description !== undefined && <Mine label="내가 쓴 설명" text={problem.description} />}
      <Button variant="secondary" onClick={editor.dismissProblem}>
        확인
      </Button>
    </div>
  )
}

function Mine({ label, text }: { label: string; text: string }) {
  return (
    <label>
      {label}
      <textarea className={fields.field} readOnly rows={3} value={text} onFocus={(event) => event.target.select()} />
    </label>
  )
}
