import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { Button } from '@/components/ui/Button'
import { CONTROL, Select } from '@/components/ui/Field'
import { LoadError } from '@/components/ui/LoadError'
import { Message } from '@/components/ui/Message'
import { Tabs } from '@/components/ui/Tabs'
import { useMe } from '@/features/auth/api'
import { useCategories } from '@/features/categories/api'
import { useArrivalNotice } from '@/lib/arrival-notice'
import { formatDate } from '@/lib/format'

import { AvailableProjects } from './AvailableProjects'
import { ClaimDialog } from './ClaimDialog'
import { PAGE_SIZE, useProjects, type ProjectFilters, type ProjectSummary } from './api'
import { daysLate, PRIORITIES, STATUSES } from './labels'
import { ProgressBar, taskCount } from './ProgressBar'
import { StatusBadge } from './StatusBadge'

const FILTERS = ['busca', 'status', 'prioridade', 'categoria', 'atrasados']

const EMPTY = {
  todos: 'Nenhum projeto cadastrado.',
  disponiveis: 'Nenhum projeto disponível no momento.',
  meus: 'Você ainda não lidera nem colabora em projetos.',
}

const oneOf = <T extends string>(options: Record<T, unknown>, value: string | null) =>
  value !== null && Object.hasOwn(options, value) ? (value as T) : undefined

/** O endereço guarda os filtros. Valores que não existem são ignorados. */
function readFilters(params: URLSearchParams): ProjectFilters {
  return {
    search: params.get('busca') || undefined,
    status: oneOf(STATUSES, params.get('status')),
    priority: oneOf(PRIORITIES, params.get('prioridade')),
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
  const [params, setParams] = useSearchParams()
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

  const change = (name: string, value: string) =>
    setParams(
      (current) => {
        if (value) current.set(name, value)
        else current.delete(name)
        if (name !== 'pagina') current.delete('pagina')
        return current
      },
      // Síncrono: os campos refletem o endereço e, sem isso, voltariam atrás por um instante.
      { replace: name !== 'pagina', flushSync: true },
    )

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
                  onClick={() => setParams(tab === 'todos' ? {} : { [tab]: '1' })}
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
    <div className="grid grid-cols-2 gap-3 md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
      <SearchBox
        label={available ? 'Buscar projeto' : 'Buscar projeto ou líder'}
        value={filters.search ?? ''}
        onChange={(value) => onChange('busca', value)}
      />
      {!available && (
        <Select
          aria-label="Status"
          value={filters.status ?? ''}
          onChange={(event) => onChange('status', event.target.value)}
        >
          <option value="">Status</option>
          {Object.entries(STATUSES).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      )}
      <Select
        aria-label="Prioridade"
        value={filters.priority ?? ''}
        onChange={(event) => onChange('prioridade', event.target.value)}
      >
        <option value="">Prioridade</option>
        {Object.entries(PRIORITIES).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Categoria"
        value={filters.category ?? ''}
        onChange={(event) => onChange('categoria', event.target.value)}
      >
        <option value="">Categoria</option>
        {categories.data?.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Select>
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

type SearchBoxProps = { label: string; value: string; onChange: (value: string) => void }

function SearchBox({ label, value, onChange }: SearchBoxProps) {
  const [text, setText] = useState(value)
  const [applied, setApplied] = useState(value)
  // O endereço mudou: por esta busca ou por fora dela (limpar filtros, voltar, menu).
  if (value !== applied) {
    setApplied(value)
    if (value !== text.trim()) setText(value)
  }

  const timer = useRef<number>(undefined)
  // Ao fim da espera, aplica sobre os filtros atuais, não sobre os de quando começou a digitar.
  const latest = useRef(onChange)
  useEffect(() => {
    latest.current = onChange
  })
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <input
      type="search"
      aria-label={label}
      placeholder={label}
      maxLength={150}
      value={text}
      onChange={(event) => {
        const next = event.target.value
        setText(next)
        // Espera a pessoa parar de digitar, em vez de consultar a cada letra.
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => latest.current(next.trim()), 300)
      }}
      className={`${CONTROL} col-span-2 placeholder:text-ink-muted md:col-span-1`}
    />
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
            <th scope="col" className="hidden px-4 py-3 font-medium lg:table-cell">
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
                  <span className="lg:hidden">, {taskCount(project.progress).toLowerCase()}</span>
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
              <td className="hidden px-4 py-3 text-ink-muted lg:table-cell">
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

type PagerProps = { page: number; total: number; onChange: (page: number) => void }

function Pager({ page, total, onChange }: PagerProps) {
  if (total <= PAGE_SIZE) return null
  const first = (page - 1) * PAGE_SIZE + 1
  const last = Math.min(page * PAGE_SIZE, total)
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <p role="status" className="text-ink-muted">
        {first} a {last} de {total} projetos
      </p>
      <div className="flex gap-3">
        <Button variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Anterior
        </Button>
        <Button variant="secondary" disabled={last >= total} onClick={() => onChange(page + 1)}>
          Próxima
        </Button>
      </div>
    </div>
  )
}
