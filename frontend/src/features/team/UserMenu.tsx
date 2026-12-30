import { Ellipsis } from 'lucide-react'

import { Menu } from '@/components/ui/Menu'
import type { Schemas } from '@/lib/api/client'

import type { User } from './api'

export type UserAction = Exclude<Schemas['UserAction'], 'change_role'>

type Props = { user: User; onSelect: (action: UserAction) => void }

export function UserMenu({ user, onSelect }: Props) {
  const labels: Record<UserAction, string> = {
    edit: 'Editar',
    create_link: user.status === 'invited' ? 'Gerar novo convite' : 'Redefinir senha',
    deactivate: 'Desativar conta',
    reactivate: 'Reativar conta',
  }
  // Mudar o perfil faz parte de "Editar", por isso não tem item próprio.
  const items = user.allowed_actions
    .filter((action) => action !== 'change_role')
    .map((key) => ({ key, label: labels[key], danger: key === 'deactivate' }))
  if (items.length === 0) return null

  return (
    <Menu items={items} onSelect={onSelect}>
      <button
        type="button"
        aria-label={`Ações para ${user.full_name}`}
        className="grid size-11 place-items-center rounded-md text-ink-muted hover:bg-canvas data-[state=open]:bg-canvas"
      >
        <Ellipsis aria-hidden="true" className="size-5" />
      </button>
    </Menu>
  )
}
