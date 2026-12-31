import { lazy, Suspense, useState } from 'react'
import { useSearchParams } from 'react-router'

import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { LoadError } from '@/components/ui/LoadError'
import { Message } from '@/components/ui/Message'
import { useProjectContext } from '@/features/projects/ProjectPage'
import { useMediaQuery } from '@/lib/use-media-query'

import { useMoveTask, useProjectTasks, type ProjectTasks, type TaskSummary } from './api'
import { TASK_STATUSES } from './labels'
import type { TaskViewProps } from './TaskBoard'
import { TaskList } from './TaskList'
import { NewTaskPanel, TaskPanel } from './TaskPanel'

// Traz junto a biblioteca de arrastar, que a lista não usa.
const TaskBoard = lazy(() => import('./TaskBoard'))

/** Concluídas visíveis antes de "Mostrar mais" (UX-03). */
const SHOWN_DONE = 3
const NOBODY = 'ninguem'

export function ProjectTasksTab() {
  const { project } = useProjectContext()
  const { data, error, isPending, refetch } = useProjectTasks(project.id)
  if (isPending) return <p className="text-ink-muted">Carregando as tarefas…</p>
  if (!data) return <LoadError error={error} onRetry={() => void refetch()} />
  return <Tasks data={data} />
}

function Tasks({ data }: { data: ProjectTasks }) {
  const { project } = useProjectContext()
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const [showAll, setShowAll] = useState(false)
  // Lido por quem usa leitor de tela. Para os demais, o cartão já mudou de lugar.
  const [spoken, setSpoken] = useState('')
  const move = useMoveTask()
  const wide = useMediaQuery('(min-width: 768px)')

  const view = params.get('ver') ?? (wide ? 'quadro' : 'lista') // UX-04
  const assignee = params.get('responsavel') ?? ''
  const openTask = Number(params.get('tarefa')) || null

  const change = (name: string, value: string, options = {}) =>
    setParams(
      (current) => {
        if (value) current.set(name, value)
        else current.delete(name)
        return current
      },
      { replace: true, preventScrollReset: true, flushSync: true, ...options },
    )

  const filtered = data.tasks.filter(
    (task) => !assignee || String(task.assignee?.id ?? NOBODY) === assignee,
  )
  const open = filtered.filter(({ status }) => status !== 'done')
  const done = filtered
    .filter(({ status }) => status === 'done')
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
  const shownDone = showAll ? done : done.slice(0, SHOWN_DONE)

  const viewProps: TaskViewProps = {
    tasks: [...open, ...shownDone],
    hiddenDone: done.length - shownDone.length,
    onShowAll: () => setShowAll(true),
    onOpen: (id) => change('tarefa', String(id), { replace: false }),
    onMove: (task, status) =>
      move.mutate(
        { id: task.id, status },
        {
          onSuccess: () => setSpoken(`“${task.title}” movida para ${TASK_STATUSES[status].label}.`),
        },
      ),
  }

  return (
    <div className="space-y-6">
      <p role="status" className="sr-only">
        {spoken}
      </p>
      {data.tasks.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <ViewSwitch view={view} onChange={(next) => change('ver', next)} />
          <AssigneeFilter
            tasks={data.tasks}
            value={assignee}
            onChange={(value) => change('responsavel', value)}
          />
          {data.can_create && (
            <Button variant="secondary" className="ml-auto" onClick={() => setCreating(true)}>
              Nova tarefa
            </Button>
          )}
        </div>
      ) : (
        <div>
          <p className="font-medium">Sem tarefas</p>
          {data.can_create && (
            <>
              <p className="mt-1 text-ink-muted">
                Divida o trabalho em tarefas para a equipe acompanhar o progresso.
              </p>
              <Button className="mt-4" onClick={() => setCreating(true)}>
                Nova tarefa
              </Button>
            </>
          )}
        </div>
      )}
      {move.isError && <Message tone="danger">{move.error.message}</Message>}
      {data.tasks.length > 0 &&
        (filtered.length === 0 ? (
          <div>
            <p className="font-medium">Nenhuma tarefa com este responsável.</p>
            <Button variant="secondary" className="mt-4" onClick={() => change('responsavel', '')}>
              Limpar filtro
            </Button>
          </div>
        ) : view === 'lista' ? (
          <TaskList {...viewProps} />
        ) : (
          <Suspense fallback={<p className="text-ink-muted">Carregando o quadro…</p>}>
            <TaskBoard {...viewProps} />
          </Suspense>
        ))}

      {creating && (
        <NewTaskPanel
          projectId={project.id}
          projectDeadline={project.planned_end}
          assignees={data.assignees}
          onClose={() => setCreating(false)}
          onCreated={(task) => {
            setCreating(false)
            setSpoken(`Tarefa “${task.title}” criada.`)
          }}
        />
      )}
      {openTask && <TaskPanel key={openTask} id={openTask} onClose={() => change('tarefa', '')} />}
    </div>
  )
}

const VIEWS = [
  ['quadro', 'Quadro'],
  ['lista', 'Lista'],
] as const

function ViewSwitch({ view, onChange }: { view: string; onChange: (view: string) => void }) {
  return (
    <div
      role="group"
      aria-label="Ver tarefas em"
      className="inline-flex overflow-hidden rounded-md border border-control bg-surface"
    >
      {VIEWS.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={view === key}
          onClick={() => onChange(key)}
          className="min-h-10.5 px-4 text-sm font-semibold transition-colors -outline-offset-2 hover:bg-accent-soft aria-pressed:bg-accent aria-pressed:text-on-accent"
        >
          {label}
        </button>
      ))}
    </div>
  )
}

type FilterProps = { tasks: TaskSummary[]; value: string; onChange: (value: string) => void }

/** Oferece só quem tem tarefa neste projeto. */
function AssigneeFilter({ tasks, value, onChange }: FilterProps) {
  const people = new Map(
    tasks.flatMap(({ assignee }) => (assignee ? [[assignee.id, assignee.full_name]] : [])),
  )
  const names = [...people].sort(([, a], [, b]) => a.localeCompare(b, 'pt-BR'))
  return (
    <Select
      aria-label="Responsável"
      className="w-full max-sm:order-last sm:w-52"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">Responsável</option>
      {names.map(([id, name]) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
      <option value={NOBODY}>Sem responsável</option>
    </Select>
  )
}
