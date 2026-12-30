import type { ReactNode } from 'react'
import { useForm } from 'react-hook-form'

import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Message } from '@/components/ui/Message'
import { applyApiError } from '@/lib/form-errors'

import { TRANSITIONS } from './actions'
import {
  useAddLink,
  useAddMember,
  useDeleteProject,
  usePeople,
  useTransition,
  type Project,
  type Transition,
} from './api'

type Props = { project: Project; onClose: () => void; onDone: (message: string) => void }

type FooterProps = {
  submitLabel: string
  pending: boolean
  danger?: boolean
  onClose: () => void
  onConfirm?: () => void
}

function Footer({ submitLabel, pending, danger, onClose, onConfirm }: FooterProps) {
  return (
    <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
      <Button variant="secondary" onClick={onClose}>
        Voltar
      </Button>
      <Button
        type={onConfirm ? 'button' : 'submit'}
        variant={danger ? 'danger' : 'primary'}
        pending={pending}
        onClick={onConfirm}
      >
        {submitLabel}
      </Button>
    </div>
  )
}

function PeopleOptions({ hide = [] }: { hide?: (number | undefined)[] }): ReactNode {
  const people = usePeople()
  return (
    <>
      <option value="">{people.isPending ? 'Carregando…' : 'Escolha uma pessoa'}</option>
      {people.data
        ?.filter(({ id }) => !hide.includes(id))
        .map(({ id, full_name }) => (
          <option key={id} value={id}>
            {full_name}
          </option>
        ))}
    </>
  )
}

export function TransitionDialog({
  action,
  project,
  onClose,
  onDone,
}: Props & { action: Transition }) {
  const { label, done, danger, dialog } = TRANSITIONS[action]
  const transition = useTransition(project.id)
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: { reason: '', leader_id: '' },
  })
  const { errors } = formState
  if (!dialog) return null

  const submit = handleSubmit(async ({ reason, leader_id }) => {
    try {
      await transition.mutateAsync({ action, reason, leader_id: Number(leader_id) })
      onDone(done)
    } catch (error) {
      const message = applyApiError(error, setError, ['reason', 'leader_id'])
      if (message) setError('root', { message })
    }
  })

  return (
    <Dialog title={dialog.title} description={dialog.text} onClose={onClose}>
      <form onSubmit={(event) => void submit(event)} noValidate className="space-y-5">
        {dialog.leader && (
          <SelectField
            label="Líder"
            error={errors.leader_id?.message}
            {...register('leader_id', { required: 'Escolha quem vai liderar.' })}
          >
            <PeopleOptions />
          </SelectField>
        )}
        {dialog.reason && (
          <TextAreaField
            label={dialog.reason}
            maxLength={1000}
            error={errors.reason?.message}
            {...register('reason', {
              validate: (value) => value.trim() !== '' || 'Preencha este campo.',
            })}
          />
        )}
        {errors.root && <Message tone="danger">{errors.root.message}</Message>}
        <Footer
          submitLabel={label}
          pending={formState.isSubmitting}
          danger={danger}
          onClose={onClose}
        />
      </form>
    </Dialog>
  )
}

export function DeleteDialog({ project, onClose, onDone }: Props) {
  const remove = useDeleteProject(project.id)
  return (
    <Dialog
      title={`Excluir ${project.name}?`}
      description="Só para cadastros feitos por engano. O projeto sai de todas as telas e não há como trazê-lo de volta por aqui. Para interromper um trabalho, use “Cancelar projeto”."
      onClose={onClose}
    >
      <div className="space-y-5">
        {remove.isError && <Message tone="danger">{remove.error.message}</Message>}
        <Footer
          submitLabel="Excluir projeto"
          danger
          pending={remove.isPending}
          onClose={onClose}
          onConfirm={() =>
            remove.mutate(undefined, { onSuccess: () => onDone(`${project.name} foi excluído.`) })
          }
        />
      </div>
    </Dialog>
  )
}

export function AddMemberDialog({ project, onClose, onDone }: Props) {
  const add = useAddMember(project.id)
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: { user_id: '' },
  })
  const { errors } = formState

  const submit = handleSubmit(async ({ user_id }) => {
    try {
      await add.mutateAsync(Number(user_id))
      onDone('Colaborador adicionado.')
    } catch (error) {
      const message = applyApiError(error, setError, ['user_id'])
      if (message) setError('root', { message })
    }
  })

  return (
    <Dialog title="Adicionar colaborador" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)} noValidate className="space-y-5">
        <SelectField
          label="Pessoa"
          hint="Aparecem as pessoas com conta ativa, exceto visualizadores."
          error={errors.user_id?.message}
          {...register('user_id', { required: 'Escolha uma pessoa.' })}
        >
          <PeopleOptions hide={[project.leader?.id, ...project.members.map(({ id }) => id)]} />
        </SelectField>
        {errors.root && <Message tone="danger">{errors.root.message}</Message>}
        <Footer submitLabel="Adicionar" pending={formState.isSubmitting} onClose={onClose} />
      </form>
    </Dialog>
  )
}

export function AddLinkDialog({ project, onClose, onDone }: Props) {
  const add = useAddLink(project.id)
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: { title: '', url: '' },
  })
  const { errors } = formState

  const submit = handleSubmit(async (values) => {
    try {
      await add.mutateAsync(values)
      onDone('Link adicionado.')
    } catch (error) {
      const message = applyApiError(error, setError, ['title', 'url'])
      if (message) setError('root', { message })
    }
  })

  return (
    <Dialog title="Adicionar link" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)} noValidate className="space-y-5">
        <TextField
          label="Título"
          autoComplete="off"
          maxLength={120}
          error={errors.title?.message}
          {...register('title', {
            validate: (value) => value.trim() !== '' || 'Informe o título.',
          })}
        />
        <TextField
          label="Endereço"
          type="url"
          autoComplete="off"
          placeholder="https://"
          maxLength={2000}
          error={errors.url?.message}
          {...register('url', {
            validate: (value) => value.trim() !== '' || 'Informe o endereço.',
          })}
        />
        {errors.root && <Message tone="danger">{errors.root.message}</Message>}
        <Footer submitLabel="Adicionar link" pending={formState.isSubmitting} onClose={onClose} />
      </form>
    </Dialog>
  )
}
