import { Link } from 'react-router'

import { Badge } from '@/components/ui/Badge'

import type { MyTask, TaskSummary } from './api'
import { TASK_STATUSES, type TaskStatus } from './labels'
import { MoveMenu } from './MoveMenu'
import type { TaskViewProps } from './TaskBoard'
import { TaskFacts } from './TaskFacts'

export function TaskList({ tasks, hiddenDone, onShowAll, onOpen, onMove }: TaskViewProps) {
  return (
    <div className="rounded-lg border border-line bg-surface">
      <ul className="divide-y divide-line">
        {tasks.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            onOpen={() => onOpen(task.id)}
            onMove={(status) => onMove(task, status)}
          />
        ))}
      </ul>
      {hiddenDone > 0 && (
        <button
          type="button"
          onClick={onShowAll}
          className="min-h-11 w-full border-t border-line text-sm font-semibold text-accent hover:underline"
        >
          Mostrar mais {hiddenDone} {hiddenDone === 1 ? 'concluída' : 'concluídas'}
        </button>
      )}
    </div>
  )
}

type RowProps = {
  task: TaskSummary
  onOpen: () => void
  onMove: (status: TaskStatus) => void
  /** Fora da página do projeto, cada linha diz de qual projeto é, e não de quem. */
  project?: MyTask['project']
}

export function TaskRow({ task, onOpen, onMove, project }: RowProps) {
  const { label, tone } = TASK_STATUSES[task.status]
  return (
    <li className="flex items-center gap-3 py-3 pr-3 pl-4 sm:pl-5">
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-6">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpen}
            className="py-0.5 text-left text-sm font-semibold break-words hover:text-accent hover:underline"
          >
            {task.title}
          </button>
          {project && (
            <Link
              to={`/projetos/${project.id}/tarefas`}
              className="block w-fit py-0.5 text-sm break-words text-ink-muted underline hover:text-accent"
            >
              {project.name}
            </Link>
          )}
          <TaskFacts task={task} showAssignee={!project} />
        </div>
        <span className="mt-2 block sm:mt-0">
          <Badge tone={tone}>{label}</Badge>
        </span>
      </div>
      <MoveMenu task={task} onMove={onMove} />
    </li>
  )
}
