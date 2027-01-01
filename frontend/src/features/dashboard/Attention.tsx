import { Ban, CalendarDays, Clock3, UserRound, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/Button'
import { plural } from '@/lib/format'

import type { AttentionItem, AttentionReason, Dashboard } from './api'
import { LongList, PANEL } from './LongList'

const ICONS: Record<AttentionReason, { icon: LucideIcon; tone: string }> = {
  late: { icon: Clock3, tone: 'bg-danger-soft text-danger' },
  blocked: { icon: Ban, tone: 'bg-danger-soft text-danger' },
  unclaimed: { icon: UserRound, tone: 'bg-accent-soft text-accent' },
  due_soon: { icon: CalendarDays, tone: 'bg-warning-soft text-warning' },
}

function deadline(days: number) {
  if (days < 0) return `O prazo venceu há ${plural(-days, 'dia', 'dias')}.`
  if (days === 0) return 'O prazo vence hoje.'
  return days === 1 ? 'O prazo vence amanhã.' : `O prazo vence em ${days} dias.`
}

/** Por que o projeto está na lista, em uma frase para cada motivo. */
function explain(project: AttentionItem): string[] {
  const { reasons, days_left, days_in_status, status_reason, progress } = project
  const remaining = progress.total - progress.done
  const lines = []
  if (days_left !== null && (reasons.includes('late') || reasons.includes('due_soon'))) {
    const tasks = plural(remaining, 'tarefa', 'tarefas')
    const verb = remaining === 1 ? 'Falta' : 'Faltam'
    lines.push(`${deadline(days_left)}${remaining > 0 ? ` ${verb} ${tasks}.` : ''}`)
  }
  if (reasons.includes('blocked')) {
    const since = days_in_status === 0 ? 'hoje' : `há ${plural(days_in_status, 'dia', 'dias')}`
    lines.push(`Bloqueado ${since}: ${status_reason}`)
  }
  if (reasons.includes('unclaimed')) lines.push('Prioridade crítica e ainda sem líder.')
  return lines
}

type AttentionProps = {
  list: Dashboard['attention']
  onClaim: (project: AttentionItem) => void
}

export function Attention({ list, onClaim }: AttentionProps) {
  return (
    <section aria-label="Atenção necessária">
      <h2 className="font-semibold">Atenção necessária</h2>
      <LongList list={list} empty="Nenhum projeto precisa de atenção agora." className={PANEL}>
        {(project) => {
          const [reason = 'due_soon'] = project.reasons
          const { icon: Icon, tone } = ICONS[reason]
          return (
            <li key={project.id} className="flex gap-4 px-4 py-4 sm:px-5">
              <span className={`grid size-8 shrink-0 place-items-center rounded-md ${tone}`}>
                <Icon aria-hidden="true" className="size-4.5" strokeWidth={1.9} />
              </span>
              <div className="flex min-w-0 grow flex-col gap-x-6 gap-y-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link
                    to={`/projetos/${project.id}`}
                    className="font-semibold break-words hover:text-accent hover:underline"
                  >
                    {project.name}
                  </Link>
                  {explain(project).map((line) => (
                    <p key={line} className="line-clamp-2 text-sm break-words text-ink-muted">
                      {line}
                    </p>
                  ))}
                </div>
                {project.allowed_actions.includes('claim') ? (
                  <Button
                    variant="secondary"
                    className="shrink-0 self-start sm:self-auto"
                    aria-label={`Assumir projeto ${project.name}`}
                    onClick={() => onClaim(project)}
                  >
                    Assumir
                  </Button>
                ) : (
                  project.leader && (
                    <p className="shrink-0 text-sm text-ink-muted">{project.leader.full_name}</p>
                  )
                )}
              </div>
            </li>
          )
        }}
      </LongList>
    </section>
  )
}
