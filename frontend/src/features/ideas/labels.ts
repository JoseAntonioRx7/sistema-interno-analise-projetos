import type { Tone } from '@/components/ui/Badge'
import type { Schemas } from '@/lib/api/client'

export type IdeaStatus = Schemas['IdeaStatus']
export type Potential = Schemas['Potential']

export const IDEA_STATUSES: Record<IdeaStatus, { label: string; tone: Tone }> = {
  new: { label: 'Nova ideia', tone: 'accent' },
  in_review: { label: 'Em avaliação', tone: 'warning' },
  approved: { label: 'Aprovada', tone: 'success' },
  rejected: { label: 'Rejeitada', tone: 'neutral' },
  converted: { label: 'Convertida em projeto', tone: 'info' },
}

export const POTENTIALS: Record<Potential, string> = { high: 'Alto', medium: 'Médio', low: 'Baixo' }
