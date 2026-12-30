import type { Tone } from '@/components/ui/Badge'
import type { Schemas } from '@/lib/api/client'

export type Role = Schemas['UserRole']
export type UserStatus = Schemas['UserStatus']

export const ROLES: Record<Role, { label: string; description: string }> = {
  member: {
    label: 'Integrante',
    description: 'Assume projetos, trabalha nas tarefas e registra ideias.',
  },
  coordinator: {
    label: 'Coordenador',
    description: 'Cria projetos, define responsáveis e avalia ideias.',
  },
  viewer: { label: 'Visualizador', description: 'Consulta as informações, sem alterar nada.' },
  admin: { label: 'Administrador', description: 'Faz tudo, inclusive gerenciar as contas.' },
}

export const STATUSES: Record<UserStatus, { label: string; tone: Tone }> = {
  active: { label: 'Ativa', tone: 'success' },
  invited: { label: 'Convite pendente', tone: 'warning' },
  inactive: { label: 'Desativada', tone: 'neutral' },
}
