import { formatDateWithWeekday } from '../../shared/date'
import fields from '../../shared/fields.module.css'
import { useToday } from '../auth/useToday'
import { PRIORITIES } from './issue'
import styles from './QuickAdd.module.css'
import { parseQuickAdd } from './quickAdd'

/** 적은 한 줄이 어떻게 해석되는지 칩으로 보여줍니다. */
export function QuickAddPreview({ text }: { text: string }) {
  const today = useToday()
  const { priority, tags, dueDate } = parseQuickAdd(text, today)
  const chips = [
    ...(priority === undefined ? [] : [PRIORITIES[priority]]),
    ...tags.map((tag) => `#${tag}`),
    ...(dueDate ? [formatDateWithWeekday(dueDate, today)] : []),
  ]
  if (chips.length === 0) return null
  return (
    <p className={styles.preview} aria-label="해석 결과">
      {chips.map((chip, index) => (
        <span key={index} className={fields.chip}>
          {chip}
        </span>
      ))}
    </p>
  )
}
