import type { ReactNode } from 'react'
import { Button } from './Button'
import styles from './Message.module.css'

/** 화면 가운데의 짧은 안내. */
export function Message({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div className={styles.message}>
      <p>{children}</p>
      {onRetry && <Button onClick={onRetry}>다시 시도</Button>}
    </div>
  )
}
