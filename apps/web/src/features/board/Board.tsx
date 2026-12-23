import {
  type Announcements,
  closestCenter,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { type ReactNode, useId, useRef, useState } from 'react'
import { Button } from '../../shared/Button'
import { Message } from '../../shared/Message'
import { useToday } from '../auth/useToday'
import type { Project } from '../projects/useProjects'
import styles from './Board.module.css'
import { DraggableCard } from './DraggableCard'
import { IssueCard } from './IssueCard'
import {
  type BoardColumn,
  columnKey,
  columnsOf,
  type Issue,
  isInColumn,
  useOpenIssues,
  useResolvedIssues,
} from './useBoard'
import { type BoardMoves, useMoveIssue } from './useMoveIssue'

type Props = {
  /** 칸을 정할 프로젝트. `projectId` 가 없으면 모든 프로젝트 보기입니다. */
  projects: Project[]
  projectId?: string
}

/** 끄는 동안 다른 칸에 미리 보여줄 자리. 아직 저장하지 않은 것입니다. */
type Preview = { issue: Issue; columnKey: string; index: number }

type Shared = {
  /** 여러 프로젝트가 섞인 보드에서만 있습니다. */
  cardProjects?: Project[]
  dragged: Issue | null
  preview: Preview | null
  moves: BoardMoves
  /** 키보드로 옮긴 카드. 다른 칸에 새로 그려질 때 초점을 이어받습니다. */
  focusIdRef: { current: string | null }
}

export function Board({ projects, projectId }: Props) {
  const open = useOpenIssues(projectId)
  const moves = useMoveIssue(projects, projectId)
  const today = useToday()
  const [dragged, setDragged] = useState<Issue | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const focusIdRef = useRef<string | null>(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // 짧게 밀면 화면을 넘기고, 길게 눌러야 끕니다.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  )

  if (open.isError && !open.data) {
    return <Message onRetry={() => open.refetch()}>이슈를 불러오지 못했습니다.</Message>
  }

  const columns = columnsOf(projects)

  function targetOf({ active, over }: DragOverEvent | DragEndEvent) {
    const column = columns.find((item) => columnKey(item) === over?.data.current?.columnKey)
    if (!column || !over || !dragged || !moves.stateFor(dragged, column)) return null
    const activeColumn = active.data.current?.columnKey
    const overIndex: number | undefined = over.data.current?.sortable?.index
    if (overIndex === undefined) return { column, index: 0 } // 빈 칸
    if (columnKey(column) === activeColumn) return { column, index: overIndex }
    const draggedRect = active.rect.current.translated
    const isBelow = draggedRect && draggedRect.top + draggedRect.height / 2 > over.rect.top + over.rect.height / 2
    return { column, index: overIndex + (isBelow ? 1 : 0) }
  }

  function onDragOver(event: DragOverEvent) {
    const target = targetOf(event)
    // 같은 칸 안에서는 dnd-kit 이 자리를 비켜 줍니다.
    if (!dragged || !target || columnKey(target.column) === event.active.data.current?.columnKey) return
    setPreview({ issue: dragged, columnKey: columnKey(target.column), index: target.index })
  }

  function onDragEnd(event: DragEndEvent) {
    const target = targetOf(event)
    // 캐시를 바꾼 것과 미리 보기를 지운 것이 한 번에 그려져 카드가 깜빡이지 않습니다.
    if (dragged && target) moves.move(dragged, target.column, target.index)
    stopDragging()
  }

  function stopDragging() {
    setDragged(null)
    setPreview(null)
  }

  const cardProjects = projectId ? undefined : projects
  const shared: Shared = { cardProjects, dragged, preview, moves, focusIdRef }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={detectCollision}
      accessibility={{ announcements: SILENT }}
      onDragStart={({ active }) => setDragged(active.data.current?.issue ?? null)}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={stopDragging}
    >
      <div className={styles.board} data-dragging={dragged !== null || undefined}>
        {columns.map((column) =>
          column.isResolved ? (
            <ResolvedColumn key={columnKey(column)} column={column} projectId={projectId} {...shared} />
          ) : (
            <Column
              key={columnKey(column)}
              column={column}
              issues={open.data?.filter((issue) => isInColumn(issue, column))}
              {...shared}
            />
          ),
        )}
      </div>
      <DragOverlay dropAnimation={null}>
        {dragged && (
          <IssueCard
            issue={dragged}
            today={today}
            project={cardProjects?.find((project) => project.id === dragged.projectId)}
            isLifted
          />
        )}
      </DragOverlay>
    </DndContext>
  )
}

/** 포인터가 있는 칸을 먼저 고르고, 그 칸에서 가장 가까운 카드를 찾습니다. */
const detectCollision: CollisionDetection = (args) => {
  const { droppableContainers } = args
  const column = pointerWithin({
    ...args,
    droppableContainers: droppableContainers.filter((item) => !item.data.current?.sortable),
  })[0]
  if (!column) return []
  const cards = droppableContainers.filter(
    (item) => item.data.current?.sortable && item.data.current.columnKey === column.id,
  )
  const nearest = closestCenter({ ...args, droppableContainers: cards })
  return nearest.length > 0 ? nearest : [column]
}

// 기본 안내는 영어입니다. 마우스와 손가락으로만 끌고, 옮긴 결과는 알림이 읽어 줍니다.
const SILENT: Announcements = {
  onDragStart: () => undefined,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => undefined,
}

function ResolvedColumn({ projectId, ...props }: Shared & { column: BoardColumn; projectId?: string }) {
  const resolved = useResolvedIssues(props.column.name, projectId)
  // 이미 보이는 카드를 뒤에서 새로 고치다 실패한 것은 알리지 않습니다.
  const isFailed = resolved.isFetchNextPageError || (resolved.isError && !resolved.data)
  return (
    <Column {...props} issues={resolved.data} hasMore={resolved.hasNextPage} isFailed={isFailed}>
      {isFailed && (
        <p className={styles.error} role="alert">
          이슈를 불러오지 못했습니다.
        </p>
      )}
      {(isFailed || resolved.hasNextPage) && (
        <Button
          variant="secondary"
          disabled={resolved.isFetching}
          onClick={() => (resolved.data ? resolved.fetchNextPage() : resolved.refetch())}
        >
          {isFailed ? '다시 시도' : '더 보기'}
        </Button>
      )}
    </Column>
  )
}

type ColumnProps = Shared & {
  column: BoardColumn
  /** 아직 불러오지 못했으면 undefined */
  issues: Issue[] | undefined
  hasMore?: boolean
  isFailed?: boolean
  children?: ReactNode
}

function Column({ column, issues, hasMore, isFailed, children, ...shared }: ColumnProps) {
  const { cardProjects, dragged, preview, moves, focusIdRef } = shared
  const titleId = useId()
  const today = useToday()
  const key = columnKey(column)
  const isAllowed = !dragged || moves.stateFor(dragged, column) !== undefined
  const { setNodeRef } = useDroppable({ id: key, data: { columnKey: key } })

  let shown = issues
  if (shown && preview) {
    shown = shown.filter((issue) => issue.id !== preview.issue.id)
    if (preview.columnKey === key) shown = shown.toSpliced(preview.index, 0, preview.issue)
  }

  return (
    <section
      ref={setNodeRef}
      className={styles.column}
      aria-labelledby={titleId}
      data-blocked={!isAllowed || undefined}
    >
      <h2 id={titleId}>
        {column.name}{' '}
        {shown && (
          <span className={styles.count}>
            {shown.length}
            {hasMore && '+'}
          </span>
        )}
      </h2>
      {!shown && !isFailed && (
        <div className={styles.skeleton} role="status" aria-label="이슈를 불러오는 중">
          <span />
          <span />
        </div>
      )}
      {shown?.length === 0 && <p className={styles.empty}>여기로 끌어 놓으세요</p>}
      {shown && shown.length > 0 && (
        <SortableContext items={shown.map((issue) => issue.id)} strategy={verticalListSortingStrategy}>
          <ul className={styles.cards}>
            {shown.map((issue) => (
              <DraggableCard
                key={issue.id}
                issue={issue}
                columnKey={key}
                today={today}
                project={cardProjects?.find((project) => project.id === issue.projectId)}
                moves={moves}
                focusIdRef={focusIdRef}
              />
            ))}
          </ul>
        </SortableContext>
      )}
      {children}
    </section>
  )
}
