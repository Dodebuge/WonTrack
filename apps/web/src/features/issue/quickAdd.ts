/** 빠른 추가 한 줄의 해석. 문법은 docs/API.md 5절이고, core-api 의 QuickAdd.kt 와 같은 규칙입니다. */
export type QuickAdd = { title: string; priority?: number; tags: string[]; dueDate?: string }

const PRIORITIES: Record<string, number> = {
  '!긴급': 0,
  '!높음': 1,
  '!보통': 2,
  '!낮음': 3,
  '!1': 0,
  '!2': 1,
  '!3': 2,
  '!4': 3,
}
const RELATIVE: Record<string, number> = { 오늘: 0, 내일: 1, 모레: 2 }
const WEEKDAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일']

export function parseQuickAdd(text: string, today: string): QuickAdd {
  const words = text.trim().split(/\s+/)
  const dueIndex = words.findLastIndex((word) => parseDate(word, today) !== undefined)
  const result: QuickAdd = { title: '', tags: [] }
  const title: string[] = []
  words.forEach((word, index) => {
    if (index === dueIndex) result.dueDate = parseDate(word, today)
    else if (Object.hasOwn(PRIORITIES, word)) result.priority = PRIORITIES[word]
    else if (word.startsWith('#') && word.length > 1) result.tags.push(word.slice(1))
    else title.push(word)
  })
  result.title = title.join(' ')
  return result
}

function parseDate(word: string, today: string): string | undefined {
  if (Object.hasOwn(RELATIVE, word)) return addDays(today, RELATIVE[word])
  const weekday = WEEKDAYS.indexOf(word)
  if (weekday >= 0) {
    // 오늘과 같은 요일은 다음 주입니다.
    const days = (weekday - new Date(today).getUTCDay() + 7) % 7
    return addDays(today, days || 7)
  }
  const full = /^(\d{4})-(\d{2})-(\d{2})$/.exec(word)
  if (full) return validDate(Number(full[1]), Number(full[2]), Number(full[3]))
  const monthDay = /^(\d{1,2})\/(\d{1,2})$/.exec(word)
  if (monthDay) {
    const year = Number(today.slice(0, 4))
    return [year, year + 1]
      .map((item) => validDate(item, Number(monthDay[1]), Number(monthDay[2])))
      .find((date) => date !== undefined && date >= today)
  }
  return undefined
}

const toText = (date: Date) => date.toISOString().slice(0, 10)

function addDays(date: string, days: number): string {
  return toText(new Date(Date.parse(date) + days * 86_400_000))
}

/** 2월 30일처럼 없는 날짜면 undefined */
function validDate(year: number, month: number, day: number): string | undefined {
  const text = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const date = new Date(text)
  return !Number.isNaN(date.getTime()) && toText(date) === text ? text : undefined
}
