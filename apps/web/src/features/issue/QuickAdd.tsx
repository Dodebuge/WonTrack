import { type FormEvent, useEffect, useRef, useState } from 'react'
import { errorMessage } from '../../api/client'
import fields from '../../shared/fields.module.css'
import { showError, showInfo } from '../../shared/toast'
import type { Project } from '../projects/useProjects'
import styles from './QuickAdd.module.css'
import { QuickAddPreview } from './QuickAddPreview'
import { useQuickAdd } from './useCreateIssue'

type Props = {
  /** 하나면 그 프로젝트에 만들고, 여럿이면 고르게 합니다. */
  projects: Project[]
  /** 이슈가 하나도 없는 프로젝트에서는 바로 적을 수 있게 커서를 둡니다. */
  autoFocus?: boolean
}

export function QuickAdd({ projects, autoFocus = false }: Props) {
  const [text, setText] = useState('')
  const [chosenId, setChosenId] = useState<string>()
  const inputRef = useRef<HTMLInputElement>(null)
  const quickAdd = useQuickAdd()
  const project = projects.find((item) => item.id === chosenId) ?? projects[0]

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus()
  }, [autoFocus])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim() || !project) return
    // 기다리지 않고 다음 것을 적을 수 있게 먼저 비웁니다.
    setText('')
    quickAdd.mutateAsync({ projectId: project.id, text }).then(
      (issue) => showInfo(`${issue.key} 을(를) 만들었습니다.`),
      (error: unknown) => {
        setText((current) => current || text)
        showError(`만들지 못했습니다. ${errorMessage(error)}`)
      },
    )
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      {projects.length > 1 && (
        <select
          className={fields.field}
          aria-label="이슈를 만들 프로젝트"
          value={project?.id}
          onChange={(event) => setChosenId(event.target.value)}
        >
          {projects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      )}
      <input
        ref={inputRef}
        className={fields.field}
        data-shortcut="quick-add"
        aria-label="빠른 추가"
        placeholder="빠른 추가: 도메인 갱신 !긴급 #관리 금요일"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={1000}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <QuickAddPreview text={text} />
    </form>
  )
}
