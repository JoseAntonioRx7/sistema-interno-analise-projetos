import type { Schemas } from '@/lib/api/client'

type Progress = Schemas['ProgressOutput']

export const taskCount = ({ done, total }: Progress) =>
  total === 0 ? 'Sem tarefas' : `${done} de ${total} ${total === 1 ? 'tarefa' : 'tarefas'}`

/** A barra é o trabalho feito; o traço, quanto do prazo já passou (UX-01). */
export function ProgressBar({
  progress,
  className = '',
}: {
  progress: Progress
  className?: string
}) {
  const { percent, elapsed_percent: elapsed } = progress
  if (percent === null) return null
  return (
    <span aria-hidden="true" className={`relative block h-1.5 rounded-full bg-line ${className}`}>
      <span
        style={{ width: `${percent}%` }}
        className="block h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
      />
      {elapsed !== null && (
        <span
          style={{ left: `${elapsed}%` }}
          className="absolute -inset-y-1.25 -ml-px w-0.5 bg-ink ring-2 ring-surface"
        />
      )}
    </span>
  )
}
