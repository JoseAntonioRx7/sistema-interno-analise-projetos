import { ArrowLeftRight } from 'lucide-react'
import type { Ref } from 'react'

import { Menu } from '@/components/ui/Menu'

import type { TaskSummary } from './api'
import { STATUS_ORDER, TASK_STATUSES, type TaskStatus } from './labels'

type Props = {
  task: TaskSummary
  onMove: (status: TaskStatus) => void
  buttonRef?: Ref<HTMLButtonElement>
}

/** Muda o status sem arrastar: por teclado, por voz ou no celular. */
export function MoveMenu({ task, onMove, buttonRef }: Props) {
  if (!task.allowed_actions.includes('move')) return null
  const items = STATUS_ORDER.filter((status) => status !== task.status).map((status) => ({
    key: status,
    label: TASK_STATUSES[status].label,
  }))
  return (
    <Menu items={items} onSelect={onMove}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Mover “${task.title}” para`}
        className="grid size-9 shrink-0 place-items-center rounded-md text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
      >
        <ArrowLeftRight aria-hidden="true" className="size-4" strokeWidth={1.75} />
      </button>
    </Menu>
  )
}
