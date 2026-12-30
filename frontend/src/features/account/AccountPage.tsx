import { useState } from 'react'
import { useForm } from 'react-hook-form'

import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/Field'
import { Message } from '@/components/ui/Message'
import { useChangePassword, type Me } from '@/features/auth/api'
import { PASSWORD_HINT } from '@/features/auth/password'
import { ROLES } from '@/features/team/labels'
import type { Schemas } from '@/lib/api/client'
import { applyApiError } from '@/lib/form-errors'

export function AccountPage({ me }: { me: Me }) {
  return (
    <>
      <title>Minha conta | Gestão de Projetos</title>
      <h1 className="text-xl font-semibold tracking-tight">Minha conta</h1>

      <dl className="mt-8 grid max-w-2xl gap-x-8 gap-y-4 sm:grid-cols-[8rem_1fr]">
        <dt className="text-ink-muted">Nome</dt>
        <dd className="font-medium">{me.full_name}</dd>
        <dt className="text-ink-muted">E-mail</dt>
        <dd className="font-medium break-all">{me.email}</dd>
        <dt className="text-ink-muted">Perfil</dt>
        <dd>
          <span className="font-medium">{ROLES[me.role].label}</span>
          <span className="block text-ink-muted">{ROLES[me.role].description}</span>
        </dd>
      </dl>
      <p className="mt-6 text-sm text-ink-muted">
        {me.permissions.includes('users.manage')
          ? 'Para corrigir seu nome ou e-mail, edite a sua conta em Equipe.'
          : 'Para corrigir algum destes dados, fale com um administrador.'}
      </p>

      <section aria-labelledby="password-title" className="mt-12 max-w-sm">
        <h2 id="password-title" className="text-lg font-semibold tracking-tight">
          Alterar senha
        </h2>
        <ChangePasswordForm email={me.email} />
      </section>
    </>
  )
}

function ChangePasswordForm({ email }: { email: string }) {
  const change = useChangePassword()
  const [saved, setSaved] = useState(false)
  const { register, handleSubmit, setError, reset, formState } =
    useForm<Schemas['ChangePasswordInput']>()
  const { errors } = formState

  const submit = handleSubmit(async (values) => {
    setSaved(false)
    try {
      await change.mutateAsync(values)
      reset()
      setSaved(true)
    } catch (error) {
      const message = applyApiError(error, setError, ['current_password', 'password'])
      if (message) setError('root', { message })
    }
  })

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="mt-5 space-y-5">
      <input type="text" autoComplete="username" value={email} readOnly hidden />
      <TextField
        label="Senha atual"
        type="password"
        autoComplete="current-password"
        error={errors.current_password?.message}
        {...register('current_password', { required: 'Informe a senha atual.' })}
      />
      <TextField
        label="Nova senha"
        type="password"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
        error={errors.password?.message}
        {...register('password', { required: 'Escolha uma senha.' })}
      />
      {errors.root && <Message tone="danger">{errors.root.message}</Message>}
      {saved && (
        <Message tone="success">Senha alterada. Os outros aparelhos foram desconectados.</Message>
      )}
      <Button type="submit" pending={formState.isSubmitting}>
        Alterar senha
      </Button>
    </form>
  )
}
