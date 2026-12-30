import { useEffect } from 'react'
import { useForm } from 'react-hook-form'

import { Dialog } from '@/components/ui/Dialog'
import { DialogFooter } from '@/components/ui/DialogFooter'
import { SelectField } from '@/components/ui/Field'
import { LoadError } from '@/components/ui/LoadError'
import { Message } from '@/components/ui/Message'
import { PeopleOptions } from '@/features/projects/dialogs'
import { applyApiError } from '@/lib/form-errors'
import type { Schemas } from '@/lib/api/client'

import { useDeactivateUser, useLedProjects, type User } from './api'

type Props = { user: User; onClose: () => void; onDone: (message: string) => void }

export function DeactivateDialog({ user, onClose, onDone }: Props) {
  const projects = useLedProjects(user.id)
  const leadsProjects = Boolean(projects.data?.length)

  return (
    <Dialog
      title={`Desativar a conta de ${user.full_name}?`}
      description={
        leadsProjects
          ? 'O acesso termina na hora. Antes, defina o que acontece com cada projeto que a pessoa lidera.'
          : 'O acesso termina na hora. O histórico é mantido, e a conta pode ser reativada depois.'
      }
      onClose={onClose}
    >
      {projects.isPending && <p className="text-ink-muted">Verificando os projetos…</p>}
      {projects.isError && !projects.data && (
        <LoadError error={projects.error} onRetry={() => void projects.refetch()} />
      )}
      {projects.data && (
        <HandoverForm
          user={user}
          projects={projects.data}
          onClose={onClose}
          onDone={onDone}
          onRefused={() => void projects.refetch()}
        />
      )}
    </Dialog>
  )
}

const RELEASE = 'release'

type FormProps = Props & {
  projects: Schemas['LedProjectOutput'][]
  /** A lista de projetos pode ter mudado com o diálogo aberto. */
  onRefused: () => void
}

function HandoverForm({ user, projects, onClose, onDone, onRefused }: FormProps) {
  const deactivate = useDeactivateUser(user.id)
  // Uma escolha por projeto: outro líder ou a devolução. A chave tem prefixo porque o
  // formulário trataria nomes só com números como posições de uma lista.
  const { register, handleSubmit, setError, setFocus, formState } = useForm<{
    destinations: Record<`p${number}`, string>
  }>()
  const { errors } = formState

  // Os campos chegam depois de o diálogo abrir, quando o foco inicial já foi definido.
  const firstId = projects[0]?.id
  useEffect(() => {
    if (firstId) setFocus(`destinations.p${firstId}`)
  }, [firstId, setFocus])

  const submit = handleSubmit(async ({ destinations }) => {
    try {
      await deactivate.mutateAsync(
        projects.map(({ id }) => {
          const choice = destinations[`p${id}`]
          return { project_id: id, leader_id: choice === RELEASE ? null : Number(choice) }
        }),
      )
      onDone(`Conta de ${user.full_name} desativada.`)
    } catch (error) {
      onRefused()
      setError('root', { message: applyApiError(error, setError, []) ?? undefined })
    }
  })

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="space-y-5">
      {projects.map(({ id, name }) => (
        <SelectField
          key={id}
          label={name}
          error={errors.destinations?.[`p${id}`]?.message}
          {...register(`destinations.p${id}`, { required: 'Escolha o destino deste projeto.' })}
        >
          <PeopleOptions placeholder="Escolha o destino" hide={[user.id]}>
            <option value={RELEASE}>Devolver para Disponíveis</option>
          </PeopleOptions>
        </SelectField>
      ))}
      {errors.root && <Message tone="danger">{errors.root.message}</Message>}
      <DialogFooter
        submitLabel="Desativar conta"
        danger
        pending={formState.isSubmitting}
        onClose={onClose}
      />
    </form>
  )
}
