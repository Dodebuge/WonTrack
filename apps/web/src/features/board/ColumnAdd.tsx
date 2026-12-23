import { type FormEvent, useState } from 'react'
import { errorMessage } from '../../api/client'
import fields from '../../shared/fields.module.css'
import { showError } from '../../shared/toast'
import { useToday } from '../auth/useToday'
import type { State } from '../issue/issue'
import { QuickAddPreview } from '../issue/QuickAddPreview'
import { parseQuickAdd } from '../issue/quickAdd'
import { useCreateIssue } from '../issue/useCreateIssue'
import styles from './Board.module.css'

/** 칸 맨 아래의 "+ 추가". */
export function ColumnAdd({ state, projectId }: { state: State; projectId: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const [text, setText] = useState('')
  const today = useToday()
  const create = useCreateIssue()

  if (!isOpen) {
    return (
      <button
        type="button"
        className={styles.add}
        aria-label={`${state.name}에 추가`}
        onClick={() => setIsOpen(true)}
      >
        + 추가
      </button>
    )
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = parseQuickAdd(text, today)
    if (!parsed.title) return
    setText('')
    create.mutateAsync({ ...parsed, projectId, stateId: state.id }).catch((error: unknown) => {
      setText((current) => current || text)
      showError(`만들지 못했습니다. ${errorMessage(error)}`)
    })
  }

  return (
    <form onSubmit={submit}>
      <input
        autoFocus
        className={`${fields.field} ${styles.addField}`}
        aria-label={`${state.name}에 만들 이슈`}
        placeholder="제목을 적고 엔터"
        autoComplete="off"
        maxLength={1000}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          if (!text.trim()) setIsOpen(false)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
          event.stopPropagation()
          setIsOpen(false)
        }}
      />
      <QuickAddPreview text={text} />
    </form>
  )
}
