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

export function formatDate(date: string, today: string): string {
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

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/** `12월 12일 금` */
export const formatDateWithWeekday = (date: string, today: string) =>
  `${formatDate(date, today)} ${WEEKDAYS[new Date(date).getUTCDay()]}`

/** 서버의 UTC 시각을 사용자 시간대로. 예: `12월 9일 21:00` */
export function formatDateTime(instant: string, timeZone: string, today: string): string {
  const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' })
  const date = new Date(instant)
  return `${formatDate(dateIn(timeZone, date), today)} ${time.format(date)}`
}
