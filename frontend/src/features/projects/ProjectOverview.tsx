import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { formatDate } from '@/lib/format'

import { useRemoveLink, useRemoveMember } from './api'
import { ProgressBar, taskCount } from './ProgressBar'
import { useProjectContext } from './ProjectPage'

const ADD_BUTTON = 'min-h-11 text-sm font-semibold text-accent hover:underline'
const REMOVE_BUTTON =
  'min-h-11 shrink-0 text-sm font-medium text-ink-muted hover:text-danger hover:underline disabled:opacity-60'

export function ProjectOverview() {
  const { project } = useProjectContext()
  const texts = [
    ['Objetivo', project.objective],
    ['Problema que resolve', project.problem],
    ['Descrição', project.description],
    ['Observações', project.notes],
  ] as const

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-8">
        {texts.map(
          ([title, text]) =>
            text && (
              <section key={title}>
                <h2 className="font-semibold">{title}</h2>
                <p className="mt-1.5 max-w-prose whitespace-pre-line break-words">{text}</p>
              </section>
            ),
        )}
        <Links />
      </div>
      <div className="space-y-8 rounded-lg border border-line bg-surface p-6">
        <Progress />
        <Facts />
        <Members />
      </div>
    </div>
  )
}

function Progress() {
  const { progress } = useProjectContext().project
  const { percent, elapsed_percent: elapsed } = progress
  return (
    <section>
      <h2 className="font-semibold">Progresso</h2>
      <p className="mt-1.5 flex justify-between gap-4 text-sm">
        <span>{taskCount(progress)}</span>
        {percent !== null && <span className="font-semibold tabular-nums">{percent}%</span>}
      </p>
      <ProgressBar progress={progress} className="mt-3" />
      {percent !== null && elapsed !== null && (
        <p className="mt-3 text-sm text-ink-muted">
          O traço mostra quanto do prazo já passou: {elapsed}%.
        </p>
      )}
    </section>
  )
}

function Facts() {
  const { project } = useProjectContext()
  const day = (value: string | null) => value && <time dateTime={value}>{formatDate(value)}</time>
  // O prazo original só interessa quando o atual já é outro (RN-17).
  const moved = project.baseline_end !== project.planned_end && project.baseline_end
  const facts: [string, ReactNode][] = [
    ['Líder', project.leader?.full_name ?? 'Sem líder'],
    ['Categoria', project.category?.name ?? 'Sem categoria'],
    project.actual_start
      ? ['Início', day(project.actual_start)]
      : ['Início previsto', day(project.planned_start) ?? 'Não definido'],
    ['Prazo', day(project.planned_end) ?? 'Não definido'],
  ]
  if (project.source_idea) {
    facts.push([
      'Ideia de origem',
      <Link to={`/ideias/${project.source_idea.id}`} className="font-medium text-accent underline">
        {project.source_idea.title}
      </Link>,
    ])
  }
  if (moved) facts.push(['Prazo original', day(moved)])
  if (project.actual_end) facts.push(['Conclusão', day(project.actual_end)])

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

function Members() {
  const { project, open, announce } = useProjectContext()
  const remove = useRemoveMember(project.id)
  const canManage = project.allowed_actions.includes('manage_members')

  return (
    <section>
      <h2 className="font-semibold">Colaboradores</h2>
      {project.members.length === 0 ? (
        <p className="mt-1.5 text-sm text-ink-muted">Nenhum colaborador.</p>
      ) : (
        <ul className="mt-1 text-sm">
          {project.members.map(({ id, full_name }) => (
            <li key={id} className="flex min-h-9 items-center justify-between gap-4">
              <span className="min-w-0 break-words">{full_name}</span>
              {canManage && (
                <button
                  type="button"
                  className={REMOVE_BUTTON}
                  aria-label={`Remover ${full_name}`}
                  disabled={remove.isPending}
                  onClick={() => {
                    announce(null)
                    remove.mutate(id, {
                      onSuccess: () =>
                        announce(
                          `${full_name} não colabora mais neste projeto. Tarefas abertas com essa pessoa ficam sem responsável.`,
                        ),
                    })
                  }}
                >
                  Remover
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {remove.isError && (
        <p role="alert" className="mt-1 text-sm font-medium text-danger">
          {remove.error.message}
        </p>
      )}
      {canManage && (
        <button type="button" className={ADD_BUTTON} onClick={() => open('add_member')}>
          Adicionar colaborador
        </button>
      )}
    </section>
  )
}

function Links() {
  const { project, open, announce } = useProjectContext()
  const remove = useRemoveLink(project.id)
  const canEdit = project.allowed_actions.includes('edit')
  if (project.links.length === 0 && !canEdit) return null

  return (
    <section>
      <h2 className="font-semibold">Links</h2>
      {project.links.length > 0 && (
        <ul className="mt-1.5 max-w-prose divide-y divide-line border-y border-line">
          {project.links.map(({ id, title, url }) => (
            <li key={id} className="flex items-center justify-between gap-4">
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 py-2.5 hover:underline"
              >
                <span className="block font-medium break-words text-accent">
                  {title}
                  <span className="sr-only"> (abre em outra janela)</span>
                </span>
                <span className="block truncate text-sm text-ink-muted">{new URL(url).host}</span>
              </a>
              {canEdit && (
                <button
                  type="button"
                  className={REMOVE_BUTTON}
                  aria-label={`Remover link ${title}`}
                  disabled={remove.isPending}
                  onClick={() => {
                    announce(null)
                    remove.mutate(id, { onSuccess: () => announce('Link removido.') })
                  }}
                >
                  Remover
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {remove.isError && (
        <p role="alert" className="mt-1 text-sm font-medium text-danger">
          {remove.error.message}
        </p>
      )}
      {canEdit && (
        <button type="button" className={ADD_BUTTON} onClick={() => open('add_link')}>
          Adicionar link
        </button>
      )}
    </section>
  )
}
