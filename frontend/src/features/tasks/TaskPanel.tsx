import { useState, type ReactNode } from 'react'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { DialogFooter } from '@/components/ui/DialogFooter'
import { SelectField } from '@/components/ui/Field'
import { LoadError } from '@/components/ui/LoadError'
import { Message } from '@/components/ui/Message'
import { ActivityList } from '@/features/activity/ActivityList'
import { Comments } from '@/features/comments/Comments'
import { daysLate, PRIORITIES } from '@/features/projects/labels'
import { ApiError } from '@/lib/api/client'
import { formatDate, formatDateTime } from '@/lib/format'

import {
  useCreateTask,
  useDeleteTask,
  useMoveTask,
  useTakeTask,
  useTask,
  useTaskActivity,
  useTaskComments,
  useUpdateTask,
  type ProjectTasks,
  type Task,
} from './api'
import { STATUS_ORDER, TASK_STATUSES, type TaskStatus } from './labels'
import { TaskForm } from './TaskForm'

type NewTaskProps = {
  projectId: number
  projectDeadline: string | null
  assignees: ProjectTasks['assignees']
  onClose: () => void
  onCreated: (task: Task) => void
}

export function NewTaskPanel({ projectId, onClose, onCreated, ...form }: NewTaskProps) {
  const create = useCreateTask(projectId)
  return (
    <Dialog side title="Nova tarefa" onClose={onClose}>
      <TaskForm
        {...form}
        submitLabel="Criar tarefa"
        onSave={async (values) => onCreated(await create.mutateAsync(values))}
        onClose={onClose}
      />
    </Dialog>
  )
}

export function TaskPanel({ id, onClose }: { id: number; onClose: () => void }) {
  const { data: task, error, refetch } = useTask(id)
  const [mode, setMode] = useState<'read' | 'edit' | 'delete'>('read')

  // Vem antes dos dados: a tarefa em memória pode ter acabado de ser excluída.
  if (error instanceof ApiError && error.status === 404) {
    return (
      <Dialog
        side
        title="Tarefa não encontrada"
        description="Ela pode ter sido excluída."
        onClose={onClose}
      >
        <Button variant="secondary" onClick={onClose}>
          Fechar
        </Button>
      </Dialog>
    )
  }
  if (!task) {
    return (
      <Dialog side title="Tarefa" onClose={onClose}>
        {error ? (
          <LoadError error={error} onRetry={() => void refetch()} />
        ) : (
          <p className="text-ink-muted">Carregando a tarefa…</p>
        )}
      </Dialog>
    )
  }
  const read = () => setMode('read')
  return (
    <Dialog side title={task.title} description={task.project.name} onClose={onClose}>
      {mode === 'read' && (
        <TaskDetails
          task={task}
          onEdit={() => setMode('edit')}
          onDelete={() => setMode('delete')}
        />
      )}
      {mode === 'edit' && <EditTask task={task} onDone={read} />}
      {mode === 'delete' && <DeleteTask task={task} onBack={read} onDeleted={onClose} />}
    </Dialog>
  )
}

function EditTask({ task, onDone }: { task: Task; onDone: () => void }) {
  const update = useUpdateTask(task.id)
  // A versão de quando a edição começou. Se a tarefa mudar no meio, o servidor recusa.
  const [version] = useState(task.version)
  return (
    <TaskForm
      task={task}
      assignees={task.assignees}
      projectDeadline={task.project.planned_end}
      submitLabel="Salvar tarefa"
      onSave={async (values) => {
        await update.mutateAsync({ ...values, version })
        onDone()
      }}
      onClose={onDone}
    />
  )
}

type DeleteTaskProps = { task: Task; onBack: () => void; onDeleted: () => void }

function DeleteTask({ task, onBack, onDeleted }: DeleteTaskProps) {
  const remove = useDeleteTask(task.id)
  return (
    <div className="space-y-5">
      <p>
        Excluir esta tarefa? Ela sai do quadro e do progresso, com os comentários, e não há como
        trazê-la de volta por aqui.
      </p>
      {remove.isError && <Message tone="danger">{remove.error.message}</Message>}
      <DialogFooter
        submitLabel="Excluir tarefa"
        danger
        pending={remove.isPending}
        onClose={onBack}
        onConfirm={() => remove.mutate(undefined, { onSuccess: onDeleted })}
      />
    </div>
  )
}

type DetailsProps = { task: Task; onEdit: () => void; onDelete: () => void }

function TaskDetails({ task, onEdit, onDelete }: DetailsProps) {
  const move = useMoveTask()
  const take = useTakeTask(task.id)
  const commenting = useTaskComments(task.id)
  const [showHistory, setShowHistory] = useState(false)
  const can = (action: Task['allowed_actions'][number]) => task.allowed_actions.includes(action)
  const { label, tone } = TASK_STATUSES[task.status]
  const error = move.error ?? take.error

  return (
    <div className="space-y-8">
      <div className="space-y-5">
        {can('move') ? (
          <SelectField
            label="Status"
            value={task.status}
            onChange={(event) =>
              move.mutate({ id: task.id, status: event.target.value as TaskStatus })
            }
          >
            {STATUS_ORDER.map((status) => (
              <option key={status} value={status}>
                {TASK_STATUSES[status].label}
              </option>
            ))}
          </SelectField>
        ) : (
          <Badge tone={tone}>{label}</Badge>
        )}
        {error && <Message tone="danger">{error.message}</Message>}
        <Facts task={task} />
        {(can('take') || can('edit') || can('delete')) && (
          <div className="flex flex-wrap gap-3">
            {can('take') && (
              <Button pending={take.isPending} onClick={() => take.mutate(undefined)}>
                Assumir tarefa
              </Button>
            )}
            {can('edit') && (
              <Button variant="secondary" onClick={onEdit}>
                Editar tarefa
              </Button>
            )}
            {can('delete') && (
              <button
                type="button"
                onClick={onDelete}
                className="min-h-11 px-2 text-sm font-medium text-danger hover:underline"
              >
                Excluir tarefa
              </button>
            )}
          </div>
        )}
      </div>
      {task.description && (
        <section>
          <h3 className="font-semibold">Descrição</h3>
          <p className="mt-1.5 whitespace-pre-line break-words">{task.description}</p>
        </section>
      )}
      <Comments comments={task.comments} canComment={can('comment')} actions={commenting} />
      {showHistory ? (
        <section>
          <h3 className="mb-3 font-semibold">Histórico</h3>
          <TaskHistory id={task.id} />
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setShowHistory(true)}
          className="min-h-11 text-sm font-semibold text-accent hover:underline"
        >
          Ver histórico da tarefa
        </button>
      )}
    </div>
  )
}

const TaskHistory = ({ id }: { id: number }) => <ActivityList activity={useTaskActivity(id)} />

function Facts({ task }: { task: Task }) {
  const { due_date: due, project } = task
  const facts: [string, ReactNode][] = [
    ['Responsável', task.assignee?.full_name ?? 'Sem responsável'],
    [
      'Prazo',
      due ? (
        <>
          <span className={task.days_late > 0 ? 'font-semibold text-danger' : ''}>
            <time dateTime={due}>{formatDate(due)}</time>
            {task.days_late > 0 && `, ${daysLate(task.days_late)}`}
          </span>
          {project.planned_end && due > project.planned_end && (
            <span className="block text-ink-muted">
              Depois do prazo do projeto, que é {formatDate(project.planned_end)}.
            </span>
          )}
        </>
      ) : (
        'Sem prazo'
      ),
    ],
    ['Prioridade', PRIORITIES[task.priority]],
  ]
  if (task.start_date) facts.push(['Início previsto', formatDate(task.start_date)])
  if (task.completed_at) facts.push(['Concluída em', formatDateTime(task.completed_at)])
  facts.push(['Criada por', task.created_by.full_name])
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2.5 text-sm">
      {facts.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-ink-muted">{term}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
