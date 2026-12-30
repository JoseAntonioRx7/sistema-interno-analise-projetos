import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router'

import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/Field'
import { Message } from '@/components/ui/Message'
import { applyApiError } from '@/lib/form-errors'

import { useLinkOwner, useMe, useSetPassword } from './api'
import { AuthLayout } from './AuthLayout'
import { PASSWORD_HINT } from './password'

export function SetPasswordPage() {
  const key = useLocation().hash.slice(1)
  const owner = useLinkOwner(key)

  return (
    <AuthLayout>
      <title>Definir senha | Gestão de Projetos</title>
      {owner.isPending && <p className="text-ink-muted">Conferindo o link…</p>}
      {owner.isError && (
        <>
          <h1 className="text-xl font-semibold tracking-tight">Não foi possível usar este link</h1>
          <p className="mt-3 text-ink-muted">{owner.error.message}</p>
          <Link to="/entrar" className="mt-6 inline-block font-medium text-accent underline">
            Ir para a página de entrada
          </Link>
        </>
      )}
      {owner.data && <SetPasswordForm linkKey={key} owner={owner.data} />}
    </AuthLayout>
  )
}

type FormProps = { linkKey: string; owner: { full_name: string; email: string } }

function SetPasswordForm({ linkKey, owner }: FormProps) {
  // Guarda quem estava conectado ao abrir: depois de salvar, já é a pessoa do link.
  const [previous] = useState(useMe().data)
  const navigate = useNavigate()
  const setPassword = useSetPassword()
  const { register, handleSubmit, setError, formState } = useForm<{ password: string }>()
  const { errors } = formState

  const submit = handleSubmit(async ({ password }) => {
    try {
      await setPassword.mutateAsync({ key: linkKey, password })
      await navigate('/', { replace: true }) // tira o link do histórico do navegador
    } catch (error) {
      const message = applyApiError(error, setError, ['password'])
      if (message) setError('root', { message })
    }
  })

  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">Defina sua senha</h1>
      <p className="mt-3 text-ink-muted">
        {owner.full_name}, você vai entrar com <strong>{owner.email}</strong>.
      </p>
      <form onSubmit={(event) => void submit(event)} noValidate className="mt-8 space-y-5">
        {previous && previous.email !== owner.email && (
          <Message tone="info">
            Este navegador está conectado como {previous.full_name}. Ao salvar, essa sessão termina.
          </Message>
        )}
        {/* Permite que o gerenciador de senhas associe a senha à conta. */}
        <input type="text" autoComplete="username" value={owner.email} readOnly hidden />
        <TextField
          label="Nova senha"
          type="password"
          autoComplete="new-password"
          autoFocus
          hint={PASSWORD_HINT}
          error={errors.password?.message}
          {...register('password', { required: 'Escolha uma senha.' })}
        />
        {errors.root && <Message tone="danger">{errors.root.message}</Message>}
        <Button type="submit" pending={formState.isSubmitting} className="w-full">
          Salvar e entrar
        </Button>
      </form>
    </>
  )
}
