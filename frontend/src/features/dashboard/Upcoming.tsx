import { Link } from 'react-router'

import type { Dashboard } from './api'
import { LongList } from './LongList'

const when = (days: number) => ['Hoje', 'Amanhã'][days] ?? `Em ${days} dias`

export function Upcoming({ list }: { list: Dashboard['upcoming'] }) {
  return (
    <section aria-label="Prazos dos próximos 7 dias">
      <h2 className="font-semibold">Prazos dos próximos 7 dias</h2>
      <LongList list={list} empty="Nada vence nos próximos 7 dias." className="">
        {({ due_date, days_left, project, task }) => (
          <li key={`${project.id}-${task?.id}`} className="flex gap-4 py-3 text-sm first:pt-0">
            <time dateTime={due_date} className="w-18 shrink-0 text-ink-muted">
              {when(days_left)}
            </time>
            <div className="min-w-0">
              <Link
                to={
                  task
                    ? `/projetos/${project.id}/tarefas?tarefa=${task.id}`
                    : `/projetos/${project.id}`
                }
                className="font-semibold break-words hover:text-accent hover:underline"
              >
                {task?.title ?? project.name}
              </Link>
              <p className="break-words text-ink-muted">
                {task
                  ? `${task.assignee?.full_name ?? 'Sem responsável'}, ${project.name}`
                  : 'Prazo do projeto'}
              </p>
            </div>
          </li>
        )}
      </LongList>
    </section>
  )
}
