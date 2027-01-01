import { useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { Button } from '@/components/ui/Button'
import { FilterSelect } from '@/components/ui/FilterSelect'
import { LoadError } from '@/components/ui/LoadError'
import { Message } from '@/components/ui/Message'
import { Pager } from '@/components/ui/Pager'
import { SearchBox } from '@/components/ui/SearchBox'
import { Tabs } from '@/components/ui/Tabs'
import { useMe } from '@/features/auth/api'
import { useCategories } from '@/features/categories/api'
import { useArrivalNotice } from '@/lib/arrival-notice'
import { oneOf } from '@/lib/one-of'
import { formatDate } from '@/lib/format'
import { useFilterParams } from '@/lib/use-filter-params'

import { AvailableProjects } from './AvailableProjects'
import { ClaimDialog } from './ClaimDialog'
import { useProjects, type ProjectFilters, type ProjectSummary } from './api'
import { LeaderFilter, PriorityFilter, StatusFilter } from './filters'
import { daysLate, PRIORITIES, STATUSES } from './labels'
import { ProgressBar, taskCount } from './ProgressBar'
import { StatusBadge } from './StatusBadge'

const FILTERS = ['busca', 'lider', 'status', 'prioridade', 'categoria', 'atrasados']

const EMPTY = {
  todos: 'Nenhum projeto cadastrado.',
  disponiveis: 'Nenhum projeto disponível no momento.',
  meus: 'Você ainda não lidera nem colabora em projetos.',
}

/** O endereço guarda os filtros. Valores que não existem são ignorados. */
function readFilters(params: URLSearchParams): ProjectFilters {
  return {
    search: params.get('busca') || undefined,
    status: oneOf(STATUSES, params.get('status')),
    priority: oneOf(PRIORITIES, params.get('prioridade')),
    leader: Number(params.get('lider')) || undefined,
    category: Number(params.get('categoria')) || undefined,
    late: params.get('atrasados') === '1' || undefined,
    mine: params.get('meus') === '1' || undefined,
    page: Number(params.get('pagina')) || undefined,
  }
}

export function ProjectsPage() {
  const { data: me } = useMe()
  const navigate = useNavigate()
  const notice = useArrivalNotice()
  const { params, change, clear } = useFilterParams()
  const available = params.get('disponiveis') === '1'
  const filters = readFilters(params)
  if (available) filters.status = 'available'
  const projects = useProjects(filters)
  // Fica na página, e não na lista: o aviso de que alguém chegou antes precisa sobreviver
  // à lista ficar vazia.
  const [claiming, setClaiming] = useState<ProjectSummary | null>(null)
  const canCreate = me?.permissions.includes('projects.create')
  const tab = available ? 'disponiveis' : filters.mine ? 'meus' : 'todos'
  const filtered = FILTERS.some((name) => params.has(name))

  return (
    <>
      <title>Projetos | Gestão de Projetos</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Projetos</h1>
        {canCreate && <Button onClick={() => void navigate('/projetos/novo')}>Novo projeto</Button>}
      </div>
      {notice && (
        <div className="mt-6">
          <Message tone="success">{notice}</Message>
        </div>
      )}
      <div className="mt-6 space-y-6">
        <Tabs
          label="Quais projetos"
          tabs={[
            { to: '/projetos', label: 'Todos', current: !filters.mine && !available },
            { to: '/projetos?disponiveis=1', label: 'Disponíveis', current: available },
            { to: '/projetos?meus=1', label: 'Meus', current: Boolean(filters.mine) },
          ]}
        />
        <Filters filters={filters} available={available} onChange={change} />
        {projects.isPending && <p className="text-ink-muted">Carregando os projetos…</p>}
        {projects.isError && !projects.data && (
          <LoadError error={projects.error} onRetry={() => void projects.refetch()} />
        )}
        {projects.data &&
          (projects.data.count === 0 ? (
            <div>
              <p className="font-medium">
                {filtered ? 'Nenhum projeto corresponde aos filtros.' : EMPTY[tab]}
              </p>
              {filtered && (
                <Button
                  variant="secondary"
                  className="mt-4"
                  onClick={() => clear(tab === 'todos' ? {} : { [tab]: '1' })}
                >
                  Limpar filtros
                </Button>
              )}
            </div>
          ) : (
            <div
              aria-busy={projects.isPlaceholderData}
              className={projects.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}
            >
              {available ? (
                <AvailableProjects projects={projects.data.results} onClaim={setClaiming} />
              ) : (
                <ProjectTable projects={projects.data.results} />
              )}
              <Pager
                page={filters.page ?? 1}
                total={projects.data.count}
                noun="projetos"
                onChange={(page) => change('pagina', page > 1 ? String(page) : '')}
              />
            </div>
          ))}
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

type FiltersProps = {
  filters: ProjectFilters
  /** Na aba Disponíveis, o status já está definido. */
  available: boolean
  onChange: (name: string, value: string) => void
}

function Filters({ filters, available, onChange }: FiltersProps) {
  const categories = useCategories()
  return (
    <div
      className={`grid grid-cols-2 gap-3 ${available ? 'md:grid-cols-[minmax(0,1.6fr)_repeat(2,minmax(0,1fr))]' : 'md:grid-cols-4 xl:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]'}`}
    >
      <SearchBox
        label={available ? 'Buscar projeto' : 'Buscar projeto ou líder'}
        className={`col-span-2 ${available ? 'md:col-span-1' : 'md:col-span-4 xl:col-span-1'}`}
        value={filters.search ?? ''}
        onChange={(value) => onChange('busca', value)}
      />
      {/* Projeto disponível ainda não tem líder, e o status já é o da aba. */}
      {!available && (
        <>
          <LeaderFilter value={filters.leader} onChange={(value) => onChange('lider', value)} />
          <StatusFilter value={filters.status} onChange={(value) => onChange('status', value)} />
        </>
      )}
      <PriorityFilter
        value={filters.priority}
        onChange={(value) => onChange('prioridade', value)}
      />
      <FilterSelect
        label="Categoria"
        value={filters.category}
        options={(categories.data ?? []).map(({ id, name }) => [id, name])}
        onChange={(value) => onChange('categoria', value)}
      />
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-sm font-medium md:col-span-full md:-mt-1">
        <input
          type="checkbox"
          checked={filters.late ?? false}
          onChange={(event) => onChange('atrasados', event.target.checked ? '1' : '')}
          className="size-4 accent-accent"
        />
        Só atrasados
      </label>
    </div>
  )
}

function Deadline({ project }: { project: ProjectSummary }) {
  if (!project.planned_end) return <span className="text-ink-muted">Sem prazo</span>
  return (
    <span
      className={`whitespace-nowrap ${project.days_late > 0 ? 'font-semibold text-danger' : ''}`}
    >
      <time dateTime={project.planned_end}>{formatDate(project.planned_end)}</time>
      {project.days_late > 0 && (
        <span className="block text-xs">{daysLate(project.days_late)}</span>
      )}
    </span>
  )
}

function ProjectTable({ projects }: { projects: ProjectSummary[] }) {
  const heading = 'hidden px-4 py-3 font-medium md:table-cell'
  const cell = 'hidden px-4 py-3 md:table-cell'
  return (
    <div className="rounded-lg border border-line bg-surface">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-ink-muted">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium sm:px-5">
              Projeto
            </th>
            <th scope="col" className={heading}>
              Status
            </th>
            <th scope="col" className={heading}>
              Prioridade
            </th>
            <th scope="col" className="hidden px-4 py-3 font-medium xl:table-cell">
              Tarefas
            </th>
            <th scope="col" className={heading}>
              Prazo
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {projects.map((project) => (
            <tr key={project.id}>
              <th scope="row" className="px-4 py-3 font-normal sm:px-5">
                <Link
                  to={`/projetos/${project.id}`}
                  className="font-semibold break-words hover:text-accent hover:underline"
                >
                  {project.name}
                </Link>
                <span className="block text-ink-muted">
                  {project.leader?.full_name ?? 'Sem líder'}
                  <span className="xl:hidden">, {taskCount(project.progress).toLowerCase()}</span>
                </span>
                <span className="mt-2 flex flex-wrap items-start gap-x-3 gap-y-1 md:hidden">
                  <StatusBadge status={project.status} />
                  <Deadline project={project} />
                </span>
              </th>
              <td className={cell}>
                <StatusBadge status={project.status} />
              </td>
              <td className={cell}>{PRIORITIES[project.priority]}</td>
              <td className="hidden px-4 py-3 text-ink-muted xl:table-cell">
                <span className="flex items-center gap-3">
                  <ProgressBar progress={project.progress} className="w-28 shrink-0" />
                  <span className="whitespace-nowrap">{taskCount(project.progress)}</span>
                </span>
                {project.progress.elapsed_percent !== null && project.progress.total > 0 && (
                  <span className="sr-only">
                    , {project.progress.elapsed_percent}% do prazo decorrido
                  </span>
                )}
              </td>
              <td className={cell}>
                <Deadline project={project} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
