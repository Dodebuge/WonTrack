import type { ReactNode } from 'react'
import { Button } from './Button'
import styles from './Message.module.css'

type Props = { children: ReactNode; onRetry?: () => void; action?: ReactNode }

/** 화면 가운데의 짧은 안내. */
export function Message({ children, onRetry, action }: Props) {
  return (
    <div className={styles.message}>
      <p>{children}</p>
      {onRetry && <Button onClick={onRetry}>다시 시도</Button>}
      {action}
    </div>
  )
}
