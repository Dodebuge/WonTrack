import { useEffect } from 'react'
import { isTyping } from './keyboard'
import { clearToasts, dismissToast, undoLatest, useToasts } from './toast'
import styles from './Toasts.module.css'

/** 화면 아래의 알림. `Ctrl`+`Z` 로도 되돌립니다. */
export function Toasts() {
  const toasts = useToasts()

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const isUndo = (event.ctrlKey || event.metaKey) && !event.shiftKey && event.code === 'KeyZ'
      if (isUndo && !isTyping(event.target) && undoLatest()) event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      // 로그아웃한 뒤에 앞사람의 되돌리기가 남지 않게 합니다.
      clearToasts()
    }
  }, [])

  return (
    <div className={styles.toasts} role="status">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`${styles.toast} ${styles[toast.tone]}`}
          role={toast.tone === 'error' ? 'alert' : undefined}
        >
          <span>{toast.message}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                dismissToast(toast.id)
                toast.onUndo?.()
              }}
            >
              되돌리기
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
