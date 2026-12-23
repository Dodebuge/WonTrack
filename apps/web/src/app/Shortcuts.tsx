import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { focusShortcut, isBoardCardFocused, isTyping, moveCardFocus } from '../shared/keyboard'
import styles from './Shortcuts.module.css'

const HELP = [
  ['n', '새 이슈 (빠른 추가)'],
  ['/', '검색'],
  ['b, l, t', '보드, 목록, 오늘'],
  ['j, k', '아래, 위 카드'],
  ['h, l', '보드의 카드에서 왼쪽, 오른쪽 칸'],
  ['Enter, Esc', '이슈 열기, 닫기'],
  ['[, ]', '카드를 앞, 다음 상태로'],
  ['Alt + ↑, ↓', '칸 안에서 위, 아래로'],
  ['Space', '목록에서 고르기'],
  ['Ctrl + Z', '되돌리기'],
  ['?', '이 도움말'],
]

/** 화면 어디서나 듣는 단축키. 카드를 옮기는 키는 카드가 직접 듣습니다. */
export function Shortcuts({ onEscape }: { onEscape: (() => void) | null }) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const helpRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    function viewPath(view: 'board' | 'list') {
      const [, base] = /^(\/p\/[^/]+|\/all)\//.exec(pathname) ?? []
      return { pathname: `${base ?? '/all'}/${view}`, search: base ? search : '' }
    }

    function run(event: KeyboardEvent): boolean {
      if (event.key === '?') {
        helpRef.current?.showModal()
        return true
      }
      if (event.key === '/') return focusShortcut('search')
      if (event.shiftKey) return false
      switch (event.code) {
        case 'KeyN':
          return focusShortcut('quick-add')
        case 'KeyB':
          void navigate(viewPath('board'))
          return true
        case 'KeyT':
          void navigate('/today')
          return true
        case 'KeyJ':
          moveCardFocus(0, 1)
          return true
        case 'KeyK':
          moveCardFocus(0, -1)
          return true
        case 'KeyH':
          moveCardFocus(-1, 0)
          return true
        case 'KeyL':
          if (isBoardCardFocused()) moveCardFocus(1, 0)
          else void navigate(viewPath('list'))
          return true
      }
      return false
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.isComposing || event.defaultPrevented || helpRef.current?.open) return
      if (event.key === 'Escape') {
        // 글을 쓰던 중이면 먼저 입력창에서 나옵니다. 자동 저장도 이때 됩니다.
        if (isTyping(event.target)) (event.target as HTMLElement).blur()
        else onEscape?.()
        return
      }
      if (isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) return
      if (run(event)) event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate, pathname, search, onEscape])

  return (
    <dialog ref={helpRef} className={styles.help} aria-label="단축키">
      <h2>단축키</h2>
      <dl>
        {HELP.map(([keys, label]) => (
          <div key={keys}>
            <dt>
              <kbd>{keys}</kbd>
            </dt>
            <dd>{label}</dd>
          </div>
        ))}
      </dl>
      <form method="dialog">
        <button>닫기</button>
      </form>
    </dialog>
  )
}
