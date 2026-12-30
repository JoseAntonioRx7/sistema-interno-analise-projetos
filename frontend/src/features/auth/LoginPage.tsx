import { useForm } from 'react-hook-form'
import { Navigate, useLocation } from 'react-router'

import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/Field'
import { Message } from '@/components/ui/Message'
import type { Schemas } from '@/lib/api/client'
import { applyApiError } from '@/lib/form-errors'

import { useLogin, useMe } from './api'
import { AuthLayout } from './AuthLayout'

export function LoginPage() {
  const { data: me } = useMe()
  const location = useLocation()
  const login = useLogin()
  const { register, handleSubmit, setError, formState } = useForm<Schemas['LoginInput']>()
  const { errors } = formState

  if (me) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from ?? '/'} replace />
  }

  const submit = handleSubmit(async (values) => {
    try {
      await login.mutateAsync(values)
    } catch (error) {
      const message = applyApiError(error, setError, ['email', 'password'])
      if (message) setError('root', { message })
    }
  })

  return (
    <AuthLayout>
      <title>Entrar | Gestão de Projetos</title>
      <h1 className="text-xl font-semibold tracking-tight">Entrar</h1>
      <form onSubmit={(event) => void submit(event)} noValidate className="mt-8 space-y-5">
        <TextField
          label="E-mail"
          type="email"
          autoComplete="username"
          autoFocus
          error={errors.email?.message}
          {...register('email', { required: 'Informe seu e-mail.' })}
        />
        <TextField
          label="Senha"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password', { required: 'Informe sua senha.' })}
        />
        {errors.root && <Message tone="danger">{errors.root.message}</Message>}
        <Button type="submit" pending={formState.isSubmitting} className="w-full">
          Entrar
        </Button>
      </form>
      <p className="mt-8 text-sm text-ink-muted">
        Esqueceu a senha ou ainda não tem acesso? Peça um link a um administrador.
      </p>
    </AuthLayout>
  )
}
