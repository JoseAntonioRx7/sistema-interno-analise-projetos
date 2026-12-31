import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { TextField } from '@/components/ui/Field'
import { Message } from '@/components/ui/Message'
import { applyApiError } from '@/lib/form-errors'

import { AccessLinkPanel } from './AccessLinkPanel'
import { useInviteUser, useUpdateUser, type AccessLink, type User, type UserInput } from './api'
import { ROLES, type Role } from './labels'

type FormProps = {
  defaultValues: UserInput
  canChangeRole: boolean
  /** Editando uma conta, que pode ter tarefas. */
  releasesTasks?: boolean
  submitLabel: string
  onSubmit: (values: UserInput) => Promise<void>
}

function UserForm({
  defaultValues,
  canChangeRole,
  releasesTasks = false,
  submitLabel,
  onSubmit,
}: FormProps) {
  const { register, control, handleSubmit, setError, formState } = useForm<UserInput>({
    defaultValues,
  })
  const { errors } = formState
  const role = useWatch({ control, name: 'role' })
  const stopsWorking = releasesTasks && role === 'viewer' && defaultValues.role !== 'viewer'

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(canChangeRole ? values : { ...values, role: defaultValues.role })
    } catch (error) {
      const message = applyApiError(error, setError, ['full_name', 'email', 'role'])
      if (message) setError('root', { message })
    }
  })

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="space-y-5">
      <TextField
        label="Nome completo"
        autoComplete="off"
        error={errors.full_name?.message}
        {...register('full_name', {
          validate: (value) => value.trim() !== '' || 'Informe o nome.',
        })}
      />
      <TextField
        label="E-mail"
        type="email"
        autoComplete="off"
        error={errors.email?.message}
        {...register('email', { required: 'Informe o e-mail.' })}
      />
      <fieldset disabled={!canChangeRole}>
        <legend className="mb-1.5 text-sm font-medium">Perfil de acesso</legend>
        {canChangeRole ? (
          <div className="divide-y divide-line rounded-md border border-control">
            {(Object.keys(ROLES) as Role[]).map((role) => (
              <label key={role} className="flex cursor-pointer gap-3 px-4 py-3">
                <input
                  type="radio"
                  value={role}
                  className="mt-1 size-4 shrink-0 accent-accent"
                  {...register('role')}
                />
                <span>
                  <span className="block text-sm font-medium">{ROLES[role].label}</span>
                  <span className="block text-sm text-ink-muted">{ROLES[role].description}</span>
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink-muted">
            {ROLES[defaultValues.role].label}. Só outro administrador pode mudar o seu perfil.
          </p>
        )}
      </fieldset>
      {stopsWorking && (
        <p className="text-sm">
          Visualizadores não recebem tarefas. As que estiverem abertas ficam sem responsável.
        </p>
      )}
      {errors.root && <Message tone="danger">{errors.root.message}</Message>}
      <div className="flex justify-end">
        <Button type="submit" pending={formState.isSubmitting} className="w-full sm:w-auto">
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}

export function InviteDialog({ onClose }: { onClose: () => void }) {
  const invite = useInviteUser()
  const [created, setCreated] = useState<{ user: User; link: AccessLink } | null>(null)

  if (created) {
    return (
      <Dialog title="Convite criado" onClose={onClose}>
        <AccessLinkPanel name={created.user.full_name} link={created.link} onClose={onClose} />
      </Dialog>
    )
  }
  return (
    <Dialog
      title="Convidar pessoa"
      description="Você recebe um link para enviar a ela. A senha é a própria pessoa quem define."
      onClose={onClose}
    >
      <UserForm
        defaultValues={{ full_name: '', email: '', role: 'member' }}
        canChangeRole
        submitLabel="Criar convite"
        onSubmit={async (values) => setCreated(await invite.mutateAsync(values))}
      />
    </Dialog>
  )
}

type EditProps = { user: User; onClose: () => void; onSaved: (message: string) => void }

export function EditDialog({ user, onClose, onSaved }: EditProps) {
  const update = useUpdateUser(user.id)
  return (
    <Dialog title={`Editar ${user.full_name}`} onClose={onClose}>
      <UserForm
        defaultValues={{ full_name: user.full_name, email: user.email, role: user.role }}
        canChangeRole={user.allowed_actions.includes('change_role')}
        releasesTasks
        submitLabel="Salvar alterações"
        onSubmit={async (values) => {
          const saved = await update.mutateAsync(values)
          onSaved(`Alterações de ${saved.full_name} salvas.`)
        }}
      />
    </Dialog>
  )
}
