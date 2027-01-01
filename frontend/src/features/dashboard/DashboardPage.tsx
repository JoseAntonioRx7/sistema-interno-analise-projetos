import { useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { LoadError } from '@/components/ui/LoadError'
import { ClaimDialog } from '@/features/projects/ClaimDialog'
import { LeaderFilter, PriorityFilter, StatusFilter } from '@/features/projects/filters'
import { PRIORITIES, STATUSES } from '@/features/projects/labels'
import { oneOf } from '@/lib/one-of'
import { useFilterParams } from '@/lib/use-filter-params'

import { useDashboard, type AttentionItem, type DashboardFilters } from './api'
import { Attention } from './Attention'
import { Completed, PERIODS } from './Completed'
import { Pace } from './Pace'
import { RecentActivity } from './RecentActivity'
import { Totals } from './Totals'
import { Upcoming } from './Upcoming'

/** O endereço guarda os filtros. Valores que não existem são ignorados. */
function readFilters(params: URLSearchParams): DashboardFilters {
  const days = Number(params.get('periodo'))
  return {
    leader: Number(params.get('lider')) || undefined,
    status: oneOf(STATUSES, params.get('status')),
    priority: oneOf(PRIORITIES, params.get('prioridade')),
    days: PERIODS.includes(days) ? days : 30,
  }
}

export function DashboardPage() {
  const navigate = useNavigate()
  const { params, change } = useFilterParams()
  const filters = readFilters(params)
  const { data, error, isPlaceholderData, refetch } = useDashboard(filters)
  const [claiming, setClaiming] = useState<AttentionItem | null>(null)
  const filtered = Boolean(filters.leader ?? filters.status ?? filters.priority)

  return (
    <>
      <title>Dashboard | Gestão de Projetos</title>
      <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:max-w-2xl sm:grid-cols-3">
        <LeaderFilter
          className="col-span-2 sm:col-span-1"
          value={filters.leader}
          onChange={(value) => change('lider', value)}
        />
        <StatusFilter value={filters.status} onChange={(value) => change('status', value)} />
        <PriorityFilter
          value={filters.priority}
          onChange={(value) => change('prioridade', value)}
        />
      </div>
      <div className="mt-6">
        {!data &&
          (error ? (
            <LoadError error={error} onRetry={() => void refetch()} />
          ) : (
            <p className="text-ink-muted">Carregando o dashboard…</p>
          ))}
        {data && !filtered && data.activity.length === 0 && (
          <div>
            <p className="font-medium">Ainda não há o que acompanhar.</p>
            <p className="mt-1 text-ink-muted">
              Os números aparecem aqui com o primeiro projeto.{' '}
              <Link to="/projetos" className="font-medium text-accent underline">
                Ir para Projetos
              </Link>
            </p>
          </div>
        )}
        {data && (filtered || data.activity.length > 0) && (
          <div
            aria-busy={isPlaceholderData}
            className={isPlaceholderData ? 'opacity-60 transition-opacity' : ''}
          >
            <Totals totals={data.totals} filters={filters} />
            <div className="mt-8 grid gap-10 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
              <div className="space-y-10">
                <Attention list={data.attention} onClaim={setClaiming} />
                <Pace list={data.pace} />
              </div>
              <div className="grid content-start gap-10 md:grid-cols-2 xl:grid-cols-1">
                <Upcoming list={data.upcoming} />
                <div className="space-y-10">
                  <Completed
                    completed={data.completed}
                    days={filters.days}
                    onChangeDays={(value) => change('periodo', value === '30' ? '' : value)}
                  />
                  <RecentActivity entries={data.activity} />
                </div>
              </div>
            </div>
            <Definitions />
          </div>
        )}
      </div>
      {claiming && (
        <ClaimDialog
          project={claiming}
          onClose={() => setClaiming(null)}
          onClaimed={(notice) =>
            void navigate(`/projetos/${claiming.id}/tarefas`, { state: { notice } })
          }
        />
      )}
    </>
  )
}

/** Todo número tem definição (docs/01-produto.md). */
function Definitions() {
  const definitions = [
    [
      'Filtros',
      'escolhem os projetos. Tudo na página, inclusive as tarefas, é só desses projetos.',
    ],
    ['Atrasado', 'o prazo passou e o trabalho não terminou. No dia do prazo ainda está em dia.'],
    ['Tarefas pendentes', 'não concluídas, em projetos que não foram encerrados.'],
    [
      'Atenção necessária',
      'prazo vencido, bloqueado, prioridade crítica sem líder, ou prazo nos próximos 7 dias.',
    ],
    [
      'Prazo decorrido',
      'dias desde o início, divididos pelos dias entre o início e o prazo. Supõe trabalho distribuído por igual: é um sinal para olhar o projeto, não prova de atraso.',
    ],
    ['Concluído', 'terminado no período escolhido, contando hoje. O restante é a situação atual.'],
    [
      'No prazo original',
      'entregue até o primeiro prazo combinado, mesmo que ele tenha sido mudado depois. Só conta projetos que tinham prazo.',
    ],
  ]
  return (
    <details className="mt-12 border-t border-line pt-2 text-sm">
      <summary className="flex min-h-11 w-fit cursor-pointer items-center font-medium text-accent hover:underline">
        Como os números são calculados
      </summary>
      <dl className="max-w-prose space-y-3 pb-2">
        {definitions.map(([term, text]) => (
          <div key={term}>
            <dt className="font-semibold">{term}</dt>
            <dd className="text-ink-muted first-letter:uppercase">{text}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
