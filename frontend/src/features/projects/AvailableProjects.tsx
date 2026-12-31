import { Link } from 'react-router'

import { Button } from '@/components/ui/Button'
import { plural } from '@/features/tasks/labels'
import { formatDate } from '@/lib/format'

import type { ProjectSummary } from './api'
import { daysLate, PRIORITIES } from './labels'
import { taskCount } from './ProgressBar'

/** Quem assume quer saber quanto falta, e um projeto devolvido já pode ter algo pronto. */
function plannedTasks({ progress }: ProjectSummary) {
  return progress.done === 0 && progress.total > 0
    ? plural(progress.total, 'tarefa prevista', 'tarefas previstas')
    : taskCount(progress)
}

type Props = { projects: ProjectSummary[]; onClaim: (project: ProjectSummary) => void }

/** Quem vai assumir precisa entender o trabalho, não comparar colunas (UX-05). */
export function AvailableProjects({ projects, onClaim }: Props) {
  return (
    <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
      {projects.map((project) => (
        <li
          key={project.id}
          className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:px-6"
        >
          <div className="min-w-0">
            <h2 className="font-semibold break-words">
              <Link to={`/projetos/${project.id}`} className="hover:text-accent hover:underline">
                {project.name}
              </Link>
            </h2>
            <p className="mt-1 line-clamp-3 max-w-prose break-words">{project.objective}</p>
            <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-muted">
              <span className={project.days_late > 0 ? 'font-semibold text-danger' : ''}>
                {project.planned_end ? `Prazo ${formatDate(project.planned_end)}` : 'Sem prazo'}
                {project.days_late > 0 && `, ${daysLate(project.days_late)}`}
              </span>
              <span>{plannedTasks(project)}</span>
              <span>Prioridade {PRIORITIES[project.priority].toLowerCase()}</span>
              {project.category && <span>{project.category.name}</span>}
            </p>
          </div>
          {project.allowed_actions.includes('claim') && (
            <Button
              className="shrink-0"
              aria-label={`Assumir projeto ${project.name}`}
              onClick={() => onClaim(project)}
            >
              Assumir projeto
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}
