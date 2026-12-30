import { useState } from 'react'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { CONTROL, Select } from '@/components/ui/Field'
import { LoadError } from '@/components/ui/LoadError'
import { Message } from '@/components/ui/Message'
import { useMe } from '@/features/auth/api'
import { formatDateTime, normalize } from '@/lib/format'

import { useReactivateUser, useUsers, type User } from './api'
import { AccessLinkDialog } from './ConfirmDialogs'
import { DeactivateDialog } from './DeactivateDialog'
import { ROLES, STATUSES, type UserStatus } from './labels'
import { EditDialog, InviteDialog } from './UserFormDialog'
import { UserMenu, type UserAction } from './UserMenu'

type OpenDialog = { type: 'invite' } | { type: Exclude<UserAction, 'reactivate'>; user: User }

export function TeamPage() {
  const { data: me } = useMe()
  const users = useUsers()
  const reactivate = useReactivateUser()
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const close = () => setDialog(null)
  const finish = (message: string) => {
    setNotice(message)
    close()
  }
  const select = (user: User, action: UserAction) => {
    setNotice(null)
    reactivate.reset()
    if (action !== 'reactivate') return setDialog({ type: action, user })
    reactivate.mutate(user.id, {
      onSuccess: () => setNotice(`Conta de ${user.full_name} reativada.`),
    })
  }

  return (
    <>
      <title>Equipe | Gestão de Projetos</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Equipe</h1>
        {me?.permissions.includes('users.manage') && (
          <Button
            onClick={() => {
              setNotice(null)
              setDialog({ type: 'invite' })
            }}
          >
            Convidar pessoa
          </Button>
        )}
      </div>

      <div className="mt-6 space-y-6">
        {notice && <Message tone="success">{notice}</Message>}
        {reactivate.isError && <Message tone="danger">{reactivate.error.message}</Message>}
        {users.isPending && <p className="text-ink-muted">Carregando a equipe…</p>}
        {users.isError && !users.data && (
          <LoadError error={users.error} onRetry={() => void users.refetch()} />
        )}
        {users.data && <UserList users={users.data} currentId={me?.id} onAction={select} />}
      </div>

      {dialog?.type === 'invite' && <InviteDialog onClose={close} />}
      {dialog?.type === 'edit' && (
        <EditDialog user={dialog.user} onClose={close} onSaved={finish} />
      )}
      {dialog?.type === 'create_link' && <AccessLinkDialog user={dialog.user} onClose={close} />}
      {dialog?.type === 'deactivate' && (
        <DeactivateDialog user={dialog.user} onClose={close} onDone={finish} />
      )}
    </>
  )
}

type ListProps = {
  users: User[]
  currentId?: number
  onAction: (user: User, action: UserAction) => void
}

function UserList({ users, currentId, onAction }: ListProps) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<UserStatus | ''>('')

  const term = normalize(search.trim())
  const visible = users.filter(
    (user) =>
      (!status || user.status === status) &&
      normalize(`${user.full_name} ${user.email}`).includes(term),
  )

  return (
    <section aria-label="Pessoas">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          aria-label="Buscar por nome ou e-mail"
          placeholder="Buscar por nome ou e-mail"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className={`${CONTROL} placeholder:text-ink-muted sm:max-w-xs`}
        />
        <Select
          aria-label="Situação da conta"
          value={status}
          onChange={(event) => setStatus(event.target.value as UserStatus | '')}
          className="sm:w-60"
        >
          <option value="">Todas as situações</option>
          {(Object.keys(STATUSES) as UserStatus[]).map((key) => (
            <option key={key} value={key}>
              {STATUSES[key].label}
            </option>
          ))}
        </Select>
      </div>

      {visible.length === 0 ? (
        <div className="mt-10">
          <p className="font-medium">Ninguém corresponde a esta busca.</p>
          <Button
            variant="secondary"
            className="mt-4"
            onClick={() => {
              setSearch('')
              setStatus('')
            }}
          >
            Limpar filtros
          </Button>
        </div>
      ) : (
        <div className="mt-4 rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-ink-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium sm:px-5">
                  Pessoa
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">
                  Perfil
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">
                  Conta
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium lg:table-cell">
                  Lidera
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium xl:table-cell">
                  Última entrada
                </th>
                <th scope="col" className="w-14">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((user) => (
                <tr key={user.id}>
                  <th scope="row" className="px-4 py-3 font-normal sm:px-5">
                    <span className="block font-medium">
                      {user.full_name}
                      {user.id === currentId && (
                        <span className="font-normal text-ink-muted"> (você)</span>
                      )}
                    </span>
                    <span className="block break-all text-ink-muted">{user.email}</span>
                    {user.leading > 0 && (
                      <span className="mt-1 block lg:hidden">
                        Lidera {projectCount(user.leading)}
                      </span>
                    )}
                    <span className="mt-2 flex flex-wrap items-center gap-2 md:hidden">
                      {ROLES[user.role].label}
                      <span className="sm:hidden">
                        <StatusBadge status={user.status} />
                      </span>
                    </span>
                  </th>
                  <td className="hidden px-4 py-3 md:table-cell">{ROLES[user.role].label}</td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <StatusBadge status={user.status} />
                  </td>
                  <td className="hidden px-4 py-3 whitespace-nowrap lg:table-cell">
                    {projectCount(user.leading)}
                  </td>
                  <td className="hidden px-4 py-3 whitespace-nowrap text-ink-muted xl:table-cell">
                    {user.last_login ? (
                      <time dateTime={user.last_login}>{formatDateTime(user.last_login)}</time>
                    ) : (
                      'Nunca entrou'
                    )}
                  </td>
                  <td className="pr-2 text-right">
                    <UserMenu user={user} onSelect={(action) => onAction(user, action)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function projectCount(count: number) {
  if (count === 0) return <span className="text-ink-muted">Nenhum projeto</span>
  return count === 1 ? '1 projeto' : `${count} projetos`
}

function StatusBadge({ status }: { status: UserStatus }) {
  const { label, tone } = STATUSES[status]
  return <Badge tone={tone}>{label}</Badge>
}
