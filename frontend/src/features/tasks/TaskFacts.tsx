import { PRIORITIES } from '@/features/projects/labels'
import { formatDate } from '@/lib/format'

import type { TaskSummary } from './api'
import { plural } from './labels'

type Props = { task: TaskSummary; showAssignee?: boolean }

/** O que se lê de relance em um cartão ou uma linha. Só mostra a prioridade que pede atenção. */
export function TaskFacts({ task, showAssignee = true }: Props) {
  const urgent = task.status !== 'done' && ['critical', 'high'].includes(task.priority)
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-muted">
      {showAssignee && (
        <span className="break-words">{task.assignee?.full_name ?? 'Sem responsável'}</span>
      )}
      {task.due_date && (
        <span className={task.days_late > 0 ? 'font-semibold text-danger' : ''}>
          {task.days_late > 0 && <span className="sr-only">Atrasada: </span>}
          <time dateTime={task.due_date}>{formatDate(task.due_date)}</time>
        </span>
      )}
      {urgent && <span>Prioridade {PRIORITIES[task.priority].toLowerCase()}</span>}
      {task.comment_count > 0 && (
        <span>{plural(task.comment_count, 'comentário', 'comentários')}</span>
      )}
    </p>
  )
}
