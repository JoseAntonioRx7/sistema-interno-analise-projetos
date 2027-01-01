import { Link } from 'react-router'

import { describe } from '@/features/activity/history'
import { formatDateTime, timeAgo } from '@/lib/format'

import type { RecentEntry } from './api'

/** Onde continuar a leitura: o projeto ou, sem ele, a ideia. */
function subject({ project, idea }: RecentEntry) {
  if (project) return { to: `/projetos/${project.id}/historico`, label: project.name }
  return idea && { to: `/ideias/${idea.id}`, label: 'Ver ideia' }
}

export function RecentActivity({ entries }: { entries: RecentEntry[] }) {
  return (
    <section aria-label="Atividade recente">
      <h2 className="font-semibold">Atividade recente</h2>
      {entries.length === 0 && (
        <p className="mt-3 text-sm text-ink-muted">Nenhuma atividade registrada.</p>
      )}
      <ol className="mt-3 divide-y divide-line text-sm">
        {entries.map((entry) => {
          const source = subject(entry)
          return (
            <li key={entry.id} className="py-3 break-words first:pt-0">
              <span className="font-semibold">{entry.actor?.full_name ?? 'O sistema'}</span>{' '}
              {describe(entry)}
              <p className="text-ink-muted">
                {source && (
                  <Link to={source.to} className="underline hover:text-accent">
                    {source.label}
                  </Link>
                )}
                {source && ', '}
                <time dateTime={entry.created_at} title={formatDateTime(entry.created_at)}>
                  {timeAgo(entry.created_at)}
                </time>
              </p>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
