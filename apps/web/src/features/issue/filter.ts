import { PRIORITIES } from './issue'

/** 주소의 쿼리에 두는 검색과 필터. 이름은 `GET /issues` 와 같습니다. */
export type IssueFilter = { q?: string; priority?: number[]; due?: string; tag?: string; state?: string[] }

const KEYS = ['q', 'priority', 'due', 'tag', 'state'] as const

export const DUE_FILTERS = [
  { value: 'overdue', label: '기한 지남' },
  { value: 'today', label: '오늘 마감' },
  { value: 'week', label: '이번 주 마감' },
  { value: 'none', label: '마감 없음' },
]

export function readFilter(params: URLSearchParams): IssueFilter {
  const list = (name: string) => params.get(name)?.split(',').filter(Boolean) ?? []
  const priority = list('priority')
    .map(Number)
    .filter((value) => PRIORITIES[value] !== undefined)
  const state = list('state')
  return {
    q: params.get('q')?.trim() || undefined,
    priority: priority.length > 0 ? priority : undefined,
    due: params.get('due') || undefined,
    tag: params.get('tag') || undefined,
    state: state.length > 0 ? state : undefined,
  }
}

/** 다른 쿼리(정렬)는 그대로 두고 필터만 바꿉니다. */
export function writeFilter(params: URLSearchParams, change: IssueFilter): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const key of KEYS) {
    if (!(key in change)) continue
    const value = change[key]?.toString()
    if (value) next.set(key, value)
    else next.delete(key)
  }
  return next
}

export const NO_FILTER: IssueFilter = Object.fromEntries(KEYS.map((key) => [key, undefined]))

export const isFiltering = (filter: IssueFilter) => KEYS.some((key) => filter[key] !== undefined)
