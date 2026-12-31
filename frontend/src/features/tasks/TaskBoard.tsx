import {
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

import type { TaskSummary } from './api'
import { STATUS_ORDER, TASK_STATUSES, type TaskStatus } from './labels'
import { MoveMenu } from './MoveMenu'
import { TaskFacts } from './TaskFacts'

export type TaskViewProps = {
  tasks: TaskSummary[]
  /** Concluídas que ficaram de fora, para a lista não crescer sem parar (UX-03). */
  hiddenDone: number
  onShowAll: () => void
  onOpen: (id: number) => void
  onMove: (task: TaskSummary, status: TaskStatus) => void
}

// O teclado usa o menu “Mover para”, então os avisos da biblioteca, em inglês, ficam de fora.
const SILENT = {
  announcements: {
    onDragStart: () => undefined,
    onDragOver: () => undefined,
    onDragEnd: () => undefined,
    onDragCancel: () => undefined,
  },
  screenReaderInstructions: { draggable: '' },
}

export default function TaskBoard({ tasks, hiddenDone, onShowAll, onOpen, onMove }: TaskViewProps) {
  const [dragging, setDragging] = useState<TaskSummary | null>(null)
  // Movido pelo menu, o cartão nasce de novo em outra coluna e recebe o foco de volta.
  const refocus = useRef<number | null>(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // No toque, só depois de segurar: um deslize continua rolando a página.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  )

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      accessibility={SILENT}
      onDragStart={({ active }) => setDragging(tasks.find(({ id }) => id === active.id) ?? null)}
      onDragCancel={() => setDragging(null)}
      onDragEnd={({ over }) => {
        const status = over?.id as TaskStatus | undefined
        if (dragging && status && status !== dragging.status) onMove(dragging, status)
        setDragging(null)
      }}
    >
      <div className="-mx-6 overflow-x-auto px-6 pb-2 sm:-mx-10 sm:px-10 lg:mx-0 lg:px-0">
        <div className="grid grid-cols-[repeat(5,minmax(17.5rem,1fr))] gap-3 lg:grid-cols-[repeat(5,minmax(11rem,1fr))]">
          {STATUS_ORDER.map((status) => {
            const items = tasks.filter((task) => task.status === status)
            const hidden = status === 'done' ? hiddenDone : 0
            return (
              <Column key={status} status={status} count={items.length + hidden}>
                {items.map((task) => (
                  <Card
                    key={task.id}
                    task={task}
                    refocus={refocus}
                    onOpen={onOpen}
                    onMove={(next) => {
                      refocus.current = task.id
                      onMove(task, next)
                    }}
                  />
                ))}
                {hidden > 0 && (
                  <li>
                    <button
                      type="button"
                      onClick={onShowAll}
                      className="min-h-11 w-full rounded-md text-sm font-semibold text-accent hover:underline"
                    >
                      Mostrar mais {hidden}
                    </button>
                  </li>
                )}
              </Column>
            )
          })}
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging && (
          <div className="cursor-grabbing rounded-md border border-accent bg-surface p-3 text-sm shadow-lg shadow-ink/15">
            <p className="font-medium break-words">{dragging.title}</p>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

type ColumnProps = { status: TaskStatus; count: number; children: ReactNode }

function Column({ status, count, children }: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const { label } = TASK_STATUSES[status]
  return (
    <section
      ref={setNodeRef}
      aria-label={label}
      className={`min-h-80 rounded-lg p-2 transition-colors ${isOver ? 'bg-accent-soft' : 'bg-line/45'}`}
    >
      <h2 className="flex items-center justify-between px-2 py-1.5 text-sm font-semibold">
        {label}
        <span className="font-normal text-ink-muted tabular-nums">{count}</span>
      </h2>
      <ul className="mt-1 space-y-2">{children}</ul>
    </section>
  )
}

type CardProps = {
  task: TaskSummary
  refocus: RefObject<number | null>
  onOpen: (id: number) => void
  onMove: (status: TaskStatus) => void
}

function Card({ task, refocus, onOpen, onMove }: CardProps) {
  const canMove = task.allowed_actions.includes('move')
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: task.id, disabled: !canMove })
  const moveButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (refocus.current === task.id) moveButton.current?.focus()
  }, [refocus, task.id])

  return (
    <li
      ref={setNodeRef}
      {...listeners}
      className={`rounded-md border border-line bg-surface p-3 ${canMove ? 'cursor-grab touch-manipulation select-none' : ''} ${isDragging ? 'opacity-40' : ''}`}
    >
      <div className="flex items-start justify-between gap-1">
        <button
          type="button"
          onClick={() => onOpen(task.id)}
          className="min-w-0 py-0.5 text-left text-sm font-medium break-words hover:text-accent hover:underline"
        >
          {task.title}
        </button>
        <span className="-mt-1.5 -mr-1.5">
          <MoveMenu task={task} onMove={onMove} buttonRef={moveButton} />
        </span>
      </div>
      <div className="mt-1.5">
        <TaskFacts task={task} />
      </div>
    </li>
  )
}
