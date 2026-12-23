import { type ReactNode, useEffect, useState } from 'react'
import { NavLink, useLocation, useSearchParams } from 'react-router'
import { Button } from '../../shared/Button'
import fields from '../../shared/fields.module.css'
import { focusShortcut } from '../../shared/keyboard'
import { DUE_FILTERS, type IssueFilter, isFiltering, NO_FILTER, readFilter, writeFilter } from './filter'
import { PRIORITIES } from './issue'
import styles from './Toolbar.module.css'
import { useTags } from './useTags'

type Props = {
  /** `/all` 또는 `/p/BLOG` */
  basePath: string
  /** 상태로도 거를 수 있는 화면(목록)에서만 넘깁니다. */
  stateNames?: string[]
}

/** 보드와 목록이 함께 쓰는 도구 줄. 고른 것은 모두 주소에 남습니다. */
export function Toolbar({ basePath, stateNames }: Props) {
  const { search } = useLocation()
  const [params, setParams] = useSearchParams()
  const filter = readFilter(params)
  const change = (next: IssueFilter) => setParams((current) => writeFilter(current, next), { replace: true })
  const activeCount = [filter.priority, filter.due, filter.tag, stateNames && filter.state].filter(Boolean).length

  return (
    <div className={styles.toolbar}>
      <nav className={styles.views} aria-label="보기">
        <NavLink to={{ pathname: `${basePath}/board`, search }}>보드</NavLink>
        <NavLink to={{ pathname: `${basePath}/list`, search }}>목록</NavLink>
      </nav>
      <SearchInput value={filter.q ?? ''} onChange={(q) => change({ q })} />
      <details className={styles.filter}>
        <summary>필터{activeCount > 0 && ` ${activeCount}`}</summary>
        <div className={styles.popover}>
          <fieldset>
            <legend>우선순위</legend>
            <CheckList
              options={PRIORITIES.map((label, value) => ({ label, value }))}
              selected={filter.priority ?? []}
              onChange={(priority) => change({ priority })}
            />
          </fieldset>
          {stateNames && (
            <fieldset>
              <legend>상태</legend>
              <CheckList
                options={stateNames.map((name) => ({ label: name, value: name }))}
                selected={filter.state ?? []}
                onChange={(state) => change({ state })}
              />
            </fieldset>
          )}
          <DueSelect value={filter.due} onChange={(due) => change({ due })} />
          <TagSelect value={filter.tag} onChange={(tag) => change({ tag })} />
        </div>
      </details>
      {isFiltering(filter) && (
        <Button variant="secondary" onClick={() => change(NO_FILTER)}>
          필터 지우기
        </Button>
      )}
      <Button className={styles.newIssue} aria-label="새 이슈" onClick={() => focusShortcut('quick-add')}>
        + <span>새 이슈</span>
      </Button>
    </div>
  )
}

function SearchInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value)
  const [shown, setShown] = useState(value)
  if (value !== shown) {
    // 필터 지우기나 뒤로 가기로 주소가 바뀌었습니다. 내가 치는 중인 공백은 그대로 둡니다.
    setShown(value)
    if (text.trim() !== value) setText(value)
  }

  useEffect(() => {
    if (text.trim() === value) return
    const timer = setTimeout(() => onChange(text.trim()), 300)
    return () => clearTimeout(timer)
    // onChange 는 그릴 때마다 새로 만들어지므로 글이 바뀔 때만 기다립니다.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [text, value])

  return (
    <input
      type="search"
      className={`${fields.field} ${styles.search}`}
      data-shortcut="search"
      aria-label="검색"
      placeholder="검색"
      value={text}
      onChange={(event) => setText(event.target.value)}
    />
  )
}

type CheckListProps<T> = {
  options: { label: string; value: T }[]
  selected: T[]
  onChange: (selected: T[]) => void
}

function CheckList<T extends string | number>({ options, selected, onChange }: CheckListProps<T>): ReactNode {
  return options.map(({ label, value }) => (
    <label key={value}>
      <input
        type="checkbox"
        checked={selected.includes(value)}
        onChange={(event) =>
          onChange(event.target.checked ? [...selected, value] : selected.filter((item) => item !== value))
        }
      />
      {label}
    </label>
  ))
}

type SelectProps = { value: string | undefined; onChange: (value: string | undefined) => void }

function DueSelect({ value, onChange }: SelectProps) {
  return (
    <label className={styles.select}>
      마감
      <select
        className={fields.field}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || undefined)}
      >
        <option value="">전체</option>
        {DUE_FILTERS.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
        {/* 주소에 직접 적은 기간 */}
        {value && !DUE_FILTERS.some((item) => item.value === value) && <option value={value}>{value}</option>}
      </select>
    </label>
  )
}

function TagSelect({ value, onChange }: SelectProps) {
  const tags = useTags()
  const names = tags.data?.map((tag) => tag.name) ?? []
  return (
    <label className={styles.select}>
      태그
      <select
        className={fields.field}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || undefined)}
      >
        <option value="">전체</option>
        {value && !names.includes(value) && <option value={value}>{value}</option>}
        {names.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}
