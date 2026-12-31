import { Link, useSearchParams } from 'react-router'

import { LoadError } from '@/components/ui/LoadError'
import { Message } from '@/components/ui/Message'
import { dayFromToday, plural } from '@/lib/format'

import { useMoveTask, useMyTasks, type MyTask } from './api'
import { TaskRow } from './TaskList'
import { TaskPanel } from './TaskPanel'

/** Prazo próximo vai até sete dias (RN-18). */
function groupByDeadline(tasks: MyTask[]) {
  const today = dayFromToday(0)
  const nextWeek = dayFromToday(7)
  const groups = [
    { title: 'Atrasadas', fits: (due: string) => due < today },
    { title: 'Hoje', fits: (due: string) => due === today },
    { title: 'Próximos 7 dias', fits: (due: string) => due > today && due <= nextWeek },
    { title: 'Depois', fits: (due: string) => due > nextWeek },
  ].map(({ title, fits }) => ({
    title,
    tasks: tasks.filter(({ due_date }) => due_date !== null && fits(due_date)),
  }))
  groups.push({ title: 'Sem prazo', tasks: tasks.filter(({ due_date }) => due_date === null) })
  return groups.filter((group) => group.tasks.length > 0)
}

export function MyTasksPage() {
  const { data, error, refetch } = useMyTasks()
  const move = useMoveTask()
  const [params, setParams] = useSearchParams()
  const openTask = Number(params.get('tarefa')) || null

  return (
    <>
      <title>Minhas atividades | Gestão de Projetos</title>
      <h1 className="text-xl font-semibold tracking-tight">Minhas atividades</h1>
      {data && data.length > 0 && (
        <p className="mt-1 text-ink-muted">
          {plural(data.length, 'tarefa aberta', 'tarefas abertas')} em todos os projetos
        </p>
      )}
      <div className="mt-8 max-w-3xl space-y-8">
        {move.isError && <Message tone="danger">{move.error.message}</Message>}
        {!data &&
          (error ? (
            <LoadError error={error} onRetry={() => void refetch()} />
          ) : (
            <p className="text-ink-muted">Carregando as tarefas…</p>
          ))}
        {data?.length === 0 && (
          <div>
            <p className="font-medium">Nenhuma tarefa aberta com você.</p>
            <p className="mt-1 text-ink-muted">
              As tarefas aparecem aqui quando você assume uma ou alguém a atribui a você.{' '}
              <Link to="/projetos?meus=1" className="font-medium text-accent underline">
                Ver meus projetos
              </Link>
            </p>
          </div>
        )}
        {groupByDeadline(data ?? []).map(({ title, tasks }) => (
          <section key={title}>
            <h2 className="font-semibold">{title}</h2>
            <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-surface">
              {tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  onOpen={() =>
                    setParams({ tarefa: String(task.id) }, { preventScrollReset: true })
                  }
                  project={task.project}
                  onMove={(status) => move.mutate({ id: task.id, status })}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
      {openTask && (
        <TaskPanel
          key={openTask}
          id={openTask}
          onClose={() => setParams({}, { replace: true, preventScrollReset: true })}
        />
      )}
    </>
  )
}
