import { useSortable } from '@dnd-kit/sortable'
import { type KeyboardEvent, useEffect, useRef } from 'react'
import type { Project } from '../projects/useProjects'
import { IssueCard } from './IssueCard'
import styles from './IssueCard.module.css'
import type { Issue } from './useBoard'
import type { BoardMoves } from './useMoveIssue'

type Props = {
  issue: Issue
  columnKey: string
  today: string
  project?: Project
  moves: BoardMoves
  focusIdRef: { current: string | null }
}

/** 끌기, 키보드, 버튼으로 옮길 수 있는 카드. */
export function DraggableCard({ issue, columnKey, today, project, moves, focusIdRef }: Props) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({
    id: issue.id,
    data: { issue, columnKey },
  })
  const cardRef = useRef<HTMLElement>(null)
  const next = moves.neighborState(issue, 1)

  useEffect(() => {
    if (focusIdRef.current !== issue.id) return
    focusIdRef.current = null
    cardRef.current?.focus()
  })

  function onKeyDown(event: KeyboardEvent) {
    // 카드 안의 버튼에서 누른 키는 버튼의 것입니다.
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey) return
    const action = event.altKey
      ? { ArrowUp: () => moves.reorder(issue, -1), ArrowDown: () => moves.reorder(issue, 1) }[event.key]
      : { '[': () => moves.step(issue, -1), ']': () => moves.step(issue, 1) }[event.key]
    if (!action) return
    event.preventDefault()
    focusIdRef.current = issue.id
    action()
  }

  return (
    <li
      ref={setNodeRef}
      className={styles.item}
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition,
      }}
      data-dragging={isDragging || undefined}
      {...listeners}
    >
      <IssueCard
        ref={cardRef}
        issue={issue}
        today={today}
        project={project}
        tabIndex={0}
        aria-label={`${issue.key} ${issue.title}`}
        aria-keyshortcuts="[ ] Alt+ArrowUp Alt+ArrowDown"
        onKeyDown={onKeyDown}
      >
        {next && (
          <button
            type="button"
            className={styles.next}
            aria-label={`다음 단계로: ${next.name}`}
            onClick={() => moves.step(issue, 1)}
          >
            다음 단계로 ({next.name})
          </button>
        )}
      </IssueCard>
    </li>
  )
}
