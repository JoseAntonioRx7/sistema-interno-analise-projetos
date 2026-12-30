import { Ellipsis } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'

import type { Schemas } from '@/lib/api/client'

import type { User } from './api'

export type UserAction = Exclude<Schemas['AllowedActionsEnum'], 'change_role'>

type Props = { user: User; onSelect: (action: UserAction) => void }

export function UserMenu({ user, onSelect }: Props) {
  const labels: Record<UserAction, string> = {
    edit: 'Editar',
    create_link: user.status === 'invited' ? 'Gerar novo convite' : 'Redefinir senha',
    deactivate: 'Desativar conta',
    reactivate: 'Reativar conta',
  }
  // Mudar o perfil faz parte de "Editar", por isso não tem item próprio.
  const actions = user.allowed_actions.filter((action) => action !== 'change_role')
  if (actions.length === 0) return null

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`Ações para ${user.full_name}`}
        className="grid size-11 place-items-center rounded-md text-ink-muted hover:bg-canvas data-[state=open]:bg-canvas"
      >
        <Ellipsis aria-hidden="true" className="size-5" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="min-w-52 animate-fade rounded-md border border-line bg-surface p-1 shadow-lg shadow-ink/10"
        >
          {actions.map((action) => (
            <DropdownMenu.Item
              key={action}
              onSelect={() => onSelect(action)}
              className={`flex min-h-11 cursor-pointer items-center rounded-sm px-3 text-sm outline-none data-highlighted:bg-accent-soft ${action === 'deactivate' ? 'text-danger' : ''}`}
            >
              {labels[action]}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
