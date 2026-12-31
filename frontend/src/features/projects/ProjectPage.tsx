import { useState } from 'react'
import { Link, Outlet, useLocation, useNavigate, useOutletContext, useParams } from 'react-router'

import { Button } from '@/components/ui/Button'
import { LoadError } from '@/components/ui/LoadError'
import { Menu, type MenuItem } from '@/components/ui/Menu'
import { Message } from '@/components/ui/Message'
import { Tabs } from '@/components/ui/Tabs'
import { ApiError } from '@/lib/api/client'
import { useArrivalNotice } from '@/lib/arrival-notice'
import { formatDate, formatDateTime } from '@/lib/format'

import { copyOf, isTransition } from './actions'
import { useProject, useTransition, type Project, type ProjectAction, type Transition } from './api'
import { ClaimDialog } from './ClaimDialog'
import {
  AddLinkDialog,
  AddMemberDialog,
  DeleteDialog,
  OpenTasksDialog,
  TransitionDialog,
} from './dialogs'
import { daysLate, PRIORITIES, STATUSES } from './labels'
import { StatusBadge } from './StatusBadge'

type OpenDialog = Transition | 'open_tasks' | 'delete' | 'add_member' | 'add_link'
type ProjectContext = {
  project: Project
  open: (dialog: OpenDialog) => void
  /** Avisa o que aconteceu; sem texto, só limpa o aviso anterior. */
  announce: (message: string | null) => void
}

export const useProjectContext = () => useOutletContext<ProjectContext>()

export function ProjectPage() {
  const id = Number(useParams().projectId)
  const project = useProject(id)

  // Vem antes dos dados: outra pessoa pode ter excluído o projeto que ainda está em memória.
  if (project.error instanceof ApiError && project.error.status === 404) {
    return (
      <>
        <title>Projeto não encontrado | Gestão de Projetos</title>
        <h1 className="text-xl font-semibold tracking-tight">Projeto não encontrado</h1>
        <p className="mt-3 text-ink-muted">Ele pode ter sido excluído.</p>
        <Link to="/projetos" className="mt-6 inline-block font-medium text-accent underline">
          Ver todos os projetos
        </Link>
      </>
    )
  }
  // `key`: aviso e diálogo de um projeto não passam para o seguinte.
  if (project.data) return <ProjectView key={id} project={project.data} />
  if (project.isError) {
    return <LoadError error={project.error} onRetry={() => void project.refetch()} />
  }
  return <p className="text-ink-muted">Carregando o projeto…</p>
}

function ProjectView({ project }: { project: Project }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const arrivalNotice = useArrivalNotice()
  const [notice, setNotice] = useState(arrivalNotice)
  const transition = useTransition(project.id)
  const base = `/projetos/${project.id}`
  const openTasks = project.progress.total - project.progress.done

  const announce = (message: string | null) => {
    transition.reset()
    setNotice(message)
  }
  const open = (next: OpenDialog) => {
    announce(null)
    setDialog(next)
  }
  const close = () => setDialog(null)
  const finish = (message: string) => {
    announce(message)
    close()
  }
  const run = (action: ProjectAction) => {
    if (action === 'edit') return void navigate(`${base}/editar`)
    if (action === 'delete') return open('delete')
    if (!isTransition(action)) return
    // Avisa antes de tentar: o servidor recusaria (RN-09).
    if (action === 'complete' && openTasks > 0) return open('open_tasks')
    const { dialog, done } = copyOf(action, project)
    if (dialog || action === 'claim') return open(action)
    announce(null)
    transition.mutate({ action, reason: '', leader_id: 0 }, { onSuccess: () => setNotice(done) })
  }

  const dialogProps = { project, onClose: close, onDone: finish }
  return (
    <>
      <title>{`${project.name} | Gestão de Projetos`}</title>
      <Link
        to="/projetos"
        className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline"
      >
        Voltar para projetos
      </Link>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight break-words">{project.name}</h1>
            <StatusBadge status={project.status} />
          </div>
          <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-muted">
            <span>{project.leader?.full_name ?? 'Sem líder'}</span>
            <span className={project.days_late > 0 ? 'font-semibold text-danger' : ''}>
              {project.planned_end ? `Prazo ${formatDate(project.planned_end)}` : 'Sem prazo'}
              {project.days_late > 0 && `, ${daysLate(project.days_late)}`}
            </span>
            <span>Prioridade {PRIORITIES[project.priority].toLowerCase()}</span>
          </p>
        </div>
        <Actions project={project} pending={transition.isPending} onSelect={run} />
      </div>

      <div className="mt-6 space-y-4 empty:hidden">
        {notice && <Message tone="success">{notice}</Message>}
        {transition.isError && <Message tone="danger">{transition.error.message}</Message>}
        {project.status_reason && (
          <div className="border-l-2 border-control pl-4 text-sm">
            <p className="whitespace-pre-line break-words">{project.status_reason}</p>
            <p className="mt-1 text-ink-muted">
              {STATUSES[project.status].label} desde {formatDateTime(project.status_changed_at)}
            </p>
          </div>
        )}
      </div>

      <div className="mt-8">
        <Tabs
          label="Seções do projeto"
          tabs={[
            {
              to: base,
              label: 'Visão geral',
              current: !/\/(tarefas|historico)\/?$/.test(pathname),
            },
            {
              to: `${base}/tarefas`,
              label: project.progress.total ? `Tarefas (${project.progress.total})` : 'Tarefas',
              current: pathname.endsWith('/tarefas'),
            },
            {
              to: `${base}/historico`,
              label: 'Histórico',
              current: pathname.endsWith('/historico'),
            },
          ]}
        />
      </div>
      <div className="mt-8">
        <Outlet context={{ project, open, announce } satisfies ProjectContext} />
      </div>

      {dialog === 'delete' && (
        <DeleteDialog
          {...dialogProps}
          onDone={(notice) => void navigate('/projetos', { replace: true, state: { notice } })}
        />
      )}
      {dialog === 'add_member' && <AddMemberDialog {...dialogProps} />}
      {dialog === 'add_link' && <AddLinkDialog {...dialogProps} />}
      {dialog === 'open_tasks' && (
        <OpenTasksDialog
          count={openTasks}
          onClose={close}
          onShow={() => {
            close()
            // Já na aba, mantém a visão e o filtro escolhidos.
            if (!pathname.endsWith('/tarefas')) void navigate(`${base}/tarefas`)
          }}
        />
      )}
      {dialog === 'claim' && (
        <ClaimDialog
          project={project}
          onClose={close}
          onClaimed={(message) => {
            finish(message)
            void navigate(`${base}/tarefas`)
          }}
        />
      )}
      {dialog && dialog !== 'claim' && isTransition(dialog) && (
        <TransitionDialog {...dialogProps} action={dialog} />
      )}
    </>
  )
}

type ActionsProps = {
  project: Project
  pending: boolean
  onSelect: (action: ProjectAction) => void
}

function Actions({ project, pending, onSelect }: ActionsProps) {
  const actions = project.allowed_actions
  // Um só destaque: o passo que faz o projeto andar.
  const { done, total } = project.progress
  const primary = (['publish', 'claim', 'resume', 'complete'] as const).find(
    (action) =>
      actions.includes(action) &&
      // Concluir só ganha destaque quando já é possível (UX-02).
      (action !== 'complete' || (total > 0 && done === total)),
  )
  const items: MenuItem<ProjectAction>[] = []
  for (const action of actions) {
    if (action === primary) continue
    if (action === 'edit') items.push({ key: action, label: 'Editar dados e prazos' })
    if (action === 'delete') items.push({ key: action, label: 'Excluir projeto', danger: true })
    if (isTransition(action)) items.push({ key: action, ...copyOf(action, project) })
  }

  return (
    <div className="flex flex-wrap gap-3">
      {primary && (
        <Button pending={pending} onClick={() => onSelect(primary)}>
          {copyOf(primary, project).label}
        </Button>
      )}
      {items.length > 0 && (
        <Menu items={items} onSelect={onSelect}>
          <Button variant="secondary">Mais ações</Button>
        </Menu>
      )}
    </div>
  )
}
