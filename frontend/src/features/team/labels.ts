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

export const STATUSES: Record<UserStatus, { label: string; tone: string }> = {
  active: { label: 'Ativa', tone: 'bg-success-soft text-success' },
  invited: { label: 'Convite pendente', tone: 'bg-warning-soft text-warning' },
  inactive: { label: 'Desativada', tone: 'bg-canvas text-ink-muted' },
}
