/** 글을 쓰는 중이면 한 글자 단축키와 되돌리기를 브라우저에 맡깁니다. */
export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input:not([type=checkbox], [type=radio]), textarea, select'))
  )
}
