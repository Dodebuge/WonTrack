/** 글을 쓰는 중이면 한 글자 단축키와 되돌리기를 브라우저에 맡깁니다. */
export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input:not([type=checkbox], [type=radio]), textarea, select'))
  )
}

/** `data-shortcut` 을 단 입력창으로 커서를 옮깁니다. 그 화면에 없으면 false. */
export function focusShortcut(name: 'quick-add' | 'search'): boolean {
  const target = document.querySelector<HTMLElement>(`[data-shortcut="${name}"]`)
  target?.focus()
  return target !== null
}

const CARD = '[data-issue-card]'
const GROUP = '[data-card-group]'

const cardsIn = (group: Element) => [...group.querySelectorAll<HTMLElement>(CARD)]

/** 초점이 있는 카드에서 위아래(dy)나 옆 묶음(dx)의 카드로 옮깁니다. 초점이 없으면 첫 카드로 갑니다. */
export function moveCardFocus(dx: number, dy: number) {
  const current = document.activeElement?.closest<HTMLElement>(CARD)
  const group = current?.closest(GROUP)
  if (!current || !group) {
    document.querySelector<HTMLElement>(CARD)?.focus()
    return
  }
  const row = cardsIn(group).indexOf(current)
  if (dy !== 0) {
    cardsIn(group)[row + dy]?.focus()
    return
  }
  // 빈 칸은 건너뜁니다.
  const groups = [...document.querySelectorAll(GROUP)].filter((item) => cardsIn(item).length > 0)
  const next = groups[groups.indexOf(group) + dx]
  if (next) cardsIn(next)[Math.min(row, cardsIn(next).length - 1)].focus()
}

export const isBoardCardFocused = () =>
  Boolean(document.activeElement?.matches(CARD) && document.querySelectorAll(GROUP).length > 1)
