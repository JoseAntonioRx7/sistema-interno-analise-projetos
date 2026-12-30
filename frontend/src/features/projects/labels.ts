import type { Tone } from '@/components/ui/Badge'
import type { Schemas } from '@/lib/api/client'

export type ProjectStatus = Schemas['ProjectStatus']
export type Priority = Schemas['Priority']

export const STATUSES: Record<ProjectStatus, { label: string; tone: Tone }> = {
  planning: { label: 'Em planejamento', tone: 'neutral' },
  available: { label: 'Disponível', tone: 'accent' },
  in_progress: { label: 'Em andamento', tone: 'info' },
  on_hold: { label: 'Em espera', tone: 'warning' },
  blocked: { label: 'Bloqueado', tone: 'danger' },
  completed: { label: 'Concluído', tone: 'success' },
  cancelled: { label: 'Cancelado', tone: 'neutral' },
}

export const PRIORITIES: Record<Priority, string> = {
  critical: 'Crítica',
  high: 'Alta',
  medium: 'Média',
  low: 'Baixa',
}

/** Carga atual, em frase. */
export function leads(count: number): string {
  if (count === 0) return 'não lidera projetos'
  return count === 1 ? 'lidera 1 projeto' : `lidera ${count} projetos`
}

export const daysLate = (days: number) =>
  days === 1 ? '1 dia de atraso' : `${days} dias de atraso`
