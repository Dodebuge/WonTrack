import { useId, useState } from 'react'
import fields from '../../shared/fields.module.css'
import styles from './IssuePanel.module.css'
import { useTags } from './useTags'

type Props = { tags: string[]; onChange: (tags: string[]) => void }

/** 엔터나 쉼표로 태그를 붙입니다. */
export function TagInput({ tags, onChange }: Props) {
  const id = useId()
  const [text, setText] = useState('')
  const known = useTags()

  function add() {
    // `#관리` 로 적어도 되고, 대소문자만 다르면 같은 태그입니다.
    const added = text.trim().replace(/^#/, '')
    setText('')
    if (added && !tags.some((tag) => tag.toLowerCase() === added.toLowerCase())) onChange([...tags, added])
  }

  return (
    <div className={styles.tags}>
      {tags.map((tag) => (
        <span key={tag} className={fields.chip}>
          {tag}
          <button
            type="button"
            aria-label={`태그 빼기: ${tag}`}
            onClick={() => onChange(tags.filter((item) => item !== tag))}
          >
            ×
          </button>
        </span>
      ))}
      <input
        id={`${id}-input`}
        className={fields.field}
        aria-label="태그 추가"
        placeholder="태그 추가"
        list={`${id}-known`}
        maxLength={50}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={add}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== ',')) return
          event.preventDefault()
          add()
        }}
      />
      <datalist id={`${id}-known`}>
        {known.data?.map((tag) => (
          <option key={tag.id} value={tag.name} />
        ))}
      </datalist>
    </div>
  )
}
