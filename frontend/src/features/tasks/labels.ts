import type { Tone } from '@/components/ui/Badge'
import type { Schemas } from '@/lib/api/client'

export type TaskStatus = Schemas['TaskStatus']

/** Na ordem das colunas do quadro. */
export const TASK_STATUSES: Record<TaskStatus, { label: string; tone: Tone }> = {
  todo: { label: 'A fazer', tone: 'neutral' },
  in_progress: { label: 'Em andamento', tone: 'info' },
  in_review: { label: 'Em revisão', tone: 'warning' },
  blocked: { label: 'Bloqueada', tone: 'danger' },
  done: { label: 'Concluída', tone: 'success' },
}
export const STATUS_ORDER = Object.keys(TASK_STATUSES) as TaskStatus[]

export const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`
