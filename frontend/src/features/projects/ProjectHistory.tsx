import { Button } from '@/components/ui/Button'
import { LoadError } from '@/components/ui/LoadError'
import { Message } from '@/components/ui/Message'
import { formatDateTime } from '@/lib/format'

import { useProjectActivity } from './api'
import { describe, details } from './history'
import { useProjectContext } from './ProjectPage'

export function ProjectHistory() {
  const { project } = useProjectContext()
  const activity = useProjectActivity(project.id)

  if (activity.isPending) return <p className="text-ink-muted">Carregando o histórico…</p>
  if (!activity.data) {
    return <LoadError error={activity.error} onRetry={() => void activity.refetch()} />
  }
  const entries = activity.data.pages.flatMap((page) => page.results)
  return (
    <div className="max-w-2xl">
      <ol aria-label="Histórico, do mais recente ao mais antigo" className="divide-y divide-line">
        {entries.map((entry) => (
          <li key={entry.id} className="py-4 first:pt-0">
            <p className="break-words">
              <span className="font-semibold">{entry.actor?.full_name ?? 'O sistema'}</span>{' '}
              {describe(entry)}
            </p>
            {details(entry).map((line) => (
              <p key={line} className="mt-1 text-sm break-words whitespace-pre-line">
                {line}
              </p>
            ))}
            <time dateTime={entry.created_at} className="mt-1 block text-sm text-ink-muted">
              {formatDateTime(entry.created_at)}
            </time>
          </li>
        ))}
      </ol>
      {activity.isError && <Message tone="danger">{activity.error.message}</Message>}
      {activity.hasNextPage && (
        <Button
          variant="secondary"
          className="mt-4"
          pending={activity.isFetchingNextPage}
          onClick={() => void activity.fetchNextPage()}
        >
          Mostrar mais
        </Button>
      )}
    </div>
  )
}
