/** 날짜만 있는 값은 모두 `2026-12-24` 형식의 문자열로 다룹니다. */

export function dateIn(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: string) => parts.find((item) => item.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000
}

function formatDate(date: string, today: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const monthDay = `${month}월 ${day}일`
  return date.slice(0, 4) === today.slice(0, 4) ? monthDay : `${year}년 ${monthDay}`
}

export type Due = { label: string; tone: 'overdue' | 'soon' | 'later' }

/** 마감 표시 규칙은 docs/UI.md 7절. */
export function describeDue(dueDate: string, today: string, isResolved: boolean): Due {
  const days = daysBetween(today, dueDate)
  if (isResolved || days > 3) return { label: formatDate(dueDate, today), tone: 'later' }
  if (days < 0) return { label: `${-days}일 지남`, tone: 'overdue' }
  return { label: days === 0 ? '오늘 마감' : `D-${days}`, tone: 'soon' }
}
