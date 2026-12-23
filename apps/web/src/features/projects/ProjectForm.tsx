import { type FormEvent, type ReactNode, useId } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { Button } from '../../shared/Button'
import styles from './ProjectForm.module.css'
import { COLORS, type ProjectValues } from './projectValues'

type Props = {
  values: ProjectValues
  onChange: (values: ProjectValues) => void
  onSubmit: () => void
  isSending: boolean
  error: unknown
  submitLabel: string
  /** 저장 버튼 옆의 안내 */
  status?: ReactNode
  /** 목록에 없는 색을 쓰던 프로젝트도 그 색을 다시 고를 수 있게 함께 보여줍니다. */
  currentColor?: string
}

export function ProjectForm(props: Props) {
  const { values, onChange, onSubmit, isSending, error, submitLabel, status, currentColor } = props
  const id = useId()
  const fieldErrors = (error instanceof ApiError && error.problem?.errors) || []
  const colors =
    !currentColor || COLORS.some((color) => isSameColor(color.value, currentColor))
      ? COLORS
      : [...COLORS, { value: currentColor, name: '지금 색' }]

  const set = (change: Partial<ProjectValues>) => onChange({ ...values, ...change })
  const messageFor = (field: string) => fieldErrors.find((item) => item.field === field)?.message
  const describe = (field: string) => ({
    'aria-invalid': messageFor(field) !== undefined,
    'aria-describedby': `${id}-${field}`,
  })
  const fieldError = (field: string) => (
    <span id={`${id}-${field}`} className={styles.error} role="alert">
      {messageFor(field)}
    </span>
  )

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!isSending) onSubmit()
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <div className={styles.field}>
        <label htmlFor={`${id}-name-input`}>이름</label>
        <input
          id={`${id}-name-input`}
          value={values.name}
          maxLength={100}
          autoComplete="off"
          onChange={(event) => set({ name: event.target.value })}
          {...describe('name')}
        />
        {fieldError('name')}
      </div>
      <div className={styles.field}>
        <label htmlFor={`${id}-key-input`}>키</label>
        <input
          id={`${id}-key-input`}
          className={styles.key}
          value={values.key}
          maxLength={8}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          onChange={(event) => set({ key: event.target.value.toUpperCase() })}
          {...describe('key')}
        />
        <span className={styles.hint}>
          이슈 번호 앞에 붙습니다. 예: {values.key || 'BLOG'}-12. 영문 대문자로 시작하는 대문자와 숫자 2~8자
        </span>
        {fieldError('key')}
      </div>
      <fieldset className={styles.colors}>
        <legend>색</legend>
        {colors.map((color) => (
          <label key={color.value}>
            <input
              type="radio"
              name={`${id}-color`}
              checked={isSameColor(color.value, values.color)}
              onChange={() => set({ color: color.value })}
            />
            <span className={styles.swatch} style={{ background: color.value }} />
            {color.name}
          </label>
        ))}
        {fieldError('color')}
      </fieldset>
      <div className={styles.field}>
        <label htmlFor={`${id}-description-input`}>설명 (선택)</label>
        <textarea
          id={`${id}-description-input`}
          rows={3}
          value={values.description}
          onChange={(event) => set({ description: event.target.value })}
          {...describe('description')}
        />
        {fieldError('description')}
      </div>
      {error != null && fieldErrors.length === 0 && (
        <p className={styles.error} role="alert">
          {errorMessage(error)}
        </p>
      )}
      <div className={styles.actions}>
        <Button type="submit" disabled={isSending}>
          {submitLabel}
        </Button>
        <span role="status">{status}</span>
      </div>
    </form>
  )
}

const isSameColor = (a: string, b: string) => a.toUpperCase() === b.toUpperCase()
