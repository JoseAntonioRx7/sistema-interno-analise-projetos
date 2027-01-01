import { Link } from 'react-router'

import { ProgressBar, taskCount } from '@/features/projects/ProgressBar'
import { formatDate } from '@/lib/format'

import type { Dashboard } from './api'
import { LongList, PANEL } from './LongList'

/** Trabalho feito ao lado do prazo decorrido, projeto a projeto (UX-01). */
export function Pace({ list }: { list: Dashboard['pace'] }) {
  return (
    <section aria-label="Ritmo dos projetos">
      <h2 className="font-semibold">Ritmo dos projetos</h2>
      {list.count > 0 && (
        <p className="mt-1 flex items-center gap-3 text-sm text-ink-muted">
          <ProgressBar
            progress={{ done: 0, total: 0, percent: 45, elapsed_percent: 70 }}
            className="w-10 shrink-0"
          />
          A barra são as tarefas concluídas. O traço é quanto do prazo já passou.
        </p>
      )}
      <LongList list={list} empty="Nenhum projeto em curso." className={PANEL}>
        {({ id, name, leader, progress, planned_end, days_late }) => (
          <li
            key={id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_15rem_6.5rem] sm:px-5"
          >
            <div className="min-w-0">
              <Link
                to={`/projetos/${id}/tarefas`}
                className="font-semibold break-words hover:text-accent hover:underline"
              >
                {name}
              </Link>
              <p className="text-sm text-ink-muted">{leader?.full_name}</p>
            </div>
            <p
              className={`text-right text-sm sm:order-last ${days_late > 0 ? 'font-semibold text-danger' : ''}`}
            >
              {planned_end ? (
                <>
                  <time dateTime={planned_end}>{formatDate(planned_end)}</time>
                  {days_late > 0 && <span className="sr-only">, atrasado</span>}
                </>
              ) : (
                <span className="text-ink-muted">Sem prazo</span>
              )}
            </p>
            <div className="col-span-2 flex items-center gap-3 text-sm text-ink-muted sm:col-span-1">
              <ProgressBar progress={progress} className="min-w-0 grow" />
              <span className="w-26 shrink-0 tabular-nums">{taskCount(progress)}</span>
              {progress.elapsed_percent !== null && (
                <span className="sr-only">{progress.elapsed_percent}% do prazo decorrido</span>
              )}
            </div>
          </li>
        )}
      </LongList>
    </section>
  )
}
