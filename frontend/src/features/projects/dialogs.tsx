import type { ReactNode } from 'react'
import { useForm } from 'react-hook-form'

import { Dialog } from '@/components/ui/Dialog'
import { DialogFooter } from '@/components/ui/DialogFooter'
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Message } from '@/components/ui/Message'
import { applyApiError } from '@/lib/form-errors'

import { copyOf } from './actions'
import { leads } from './labels'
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

type OptionsProps = {
  /** Texto da opção vazia. */
  placeholder?: string
  hide?: (number | undefined)[]
  /** Opções que vêm antes das pessoas. */
  children?: ReactNode
}

/** Mostra a carga ao lado do nome, para quem distribui o trabalho. */
export function PeopleOptions({
  placeholder = 'Escolha uma pessoa',
  hide = [],
  children,
}: OptionsProps): ReactNode {
  const people = usePeople()
  return (
    <>
      <option value="">{people.isPending ? 'Carregando…' : placeholder}</option>
      {children}
      {people.data
        ?.filter(({ id }) => !hide.includes(id))
        .map(({ id, full_name, leading }) => (
          <option key={id} value={id}>
            {leading === null ? full_name : `${full_name} (${leads(leading)})`}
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
  const { label, done, danger, dialog } = copyOf(action, project)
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
            <PeopleOptions hide={action === 'assign_leader' ? [project.leader?.id] : []} />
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
        <DialogFooter
          submitLabel={label}
          pending={formState.isSubmitting}
          danger={danger}
          onClose={onClose}
        />
      </form>
    </Dialog>
  )
}

type OpenTasksProps = { count: number; onClose: () => void; onShow: () => void }

export function OpenTasksDialog({ count, onClose, onShow }: OpenTasksProps) {
  return (
    <Dialog
      title={count === 1 ? 'Ainda falta 1 tarefa' : `Ainda faltam ${count} tarefas`}
      description="O projeto só é concluído quando nenhuma tarefa estiver aberta. Conclua as que faltam ou exclua as que não serão feitas."
      onClose={onClose}
    >
      <DialogFooter
        submitLabel="Ver tarefas"
        pending={false}
        onClose={onClose}
        onConfirm={onShow}
      />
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
        <DialogFooter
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
        <DialogFooter submitLabel="Adicionar" pending={formState.isSubmitting} onClose={onClose} />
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
        <DialogFooter
          submitLabel="Adicionar link"
          pending={formState.isSubmitting}
          onClose={onClose}
        />
      </form>
    </Dialog>
  )
}
