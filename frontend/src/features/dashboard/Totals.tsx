import { Link } from 'react-router'

import type { Dashboard, DashboardFilters } from './api'

/** A lista de projetos com os mesmos filtros, para que mostre o mesmo número. */
function listAddress({ leader, status, priority }: DashboardFilters, extra: [string, string]) {
  const params = new URLSearchParams()
  if (leader) params.set('lider', String(leader))
  if (status) params.set('status', status)
  if (priority) params.set('prioridade', priority)
  params.set(...extra)
  // A aba Disponíveis já define o status e é onde se assume um projeto.
  if (params.has('disponiveis')) params.delete('status')
  return `/projetos?${params}`
}

type TotalsProps = { totals: Dashboard['totals']; filters: DashboardFilters }

/** Uma faixa de texto, sem cartões: o destaque da página é o que precisa de atenção (UX-06). */
export function Totals({ totals, filters }: TotalsProps) {
  const projects: { label: string; count: number; filter: [string, string] }[] = [
    { label: 'Em andamento', count: totals.in_progress, filter: ['status', 'in_progress'] },
    { label: 'Disponíveis', count: totals.available, filter: ['disponiveis', '1'] },
    { label: 'Em espera', count: totals.on_hold, filter: ['status', 'on_hold'] },
    { label: 'Bloqueados', count: totals.blocked, filter: ['status', 'blocked'] },
    { label: 'Atrasados', count: totals.late, filter: ['atrasados', '1'] },
  ]
  const item = 'flex min-h-11 items-center gap-2 text-sm text-ink-muted'
  const number = 'text-lg font-semibold text-ink tabular-nums'
  return (
    <ul
      aria-label="Situação atual"
      className="grid grid-cols-2 gap-x-7 border-y border-line py-2 sm:flex sm:flex-wrap"
    >
      {projects.map(({ label, count, filter }) => (
        <li key={label}>
          {count > 0 ? (
            <Link
              to={listAddress(filters, filter)}
              className={`${item} hover:text-accent hover:underline`}
            >
              <span className={number}>{count}</span> {label}
            </Link>
          ) : (
            <p className={item}>
              <span className={number}>0</span> {label}
            </p>
          )}
        </li>
      ))}
      <li className={`${item} col-span-2`}>
        <span className={number}>{totals.open_tasks}</span>
        <span>
          {totals.open_tasks === 1 ? 'Tarefa pendente' : 'Tarefas pendentes'}
          {totals.late_tasks > 0 && (
            <>
              , <span className="font-semibold text-danger">{totals.late_tasks} em atraso</span>
            </>
          )}
        </span>
      </li>
    </ul>
  )
}
