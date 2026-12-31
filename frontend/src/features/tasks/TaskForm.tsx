import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { DialogFooter } from '@/components/ui/DialogFooter'
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Message } from '@/components/ui/Message'
import { PRIORITIES, type Priority } from '@/features/projects/labels'
import type { Schemas } from '@/lib/api/client'
import { applyApiError } from '@/lib/form-errors'
import { formatDate } from '@/lib/format'

import type { Task, TaskInput } from './api'

type Person = Schemas['PersonOutput']

type Props = {
  task?: Task
  /** Quem a pessoa conectada pode escolher. */
  assignees: readonly Person[]
  projectDeadline: string | null
  submitLabel: string
  onSave: (values: TaskInput) => Promise<unknown>
  onClose: () => void
}

const FIELDS = [
  'title',
  'description',
  'priority',
  'assignee_id',
  'start_date',
  'due_date',
] as const

export function TaskForm({
  task,
  assignees,
  projectDeadline,
  submitLabel,
  onSave,
  onClose,
}: Props) {
  const { register, handleSubmit, setError, setFocus, control, formState } = useForm({
    defaultValues: {
      title: task?.title ?? '',
      description: task?.description ?? '',
      priority: task?.priority ?? ('medium' as Priority),
      assignee_id: String(task?.assignee?.id ?? ''),
      start_date: task?.start_date ?? '',
      due_date: task?.due_date ?? '',
    },
  })
  const { errors } = formState
  const canAssign = !task || task.allowed_actions.includes('assign')
  // Quem já é o responsável continua na lista, mesmo que não pudesse ser escolhido agora.
  const current = task?.assignee
  const people =
    current && !assignees.some(({ id }) => id === current.id) ? [current, ...assignees] : assignees
  const due = useWatch({ control, name: 'due_date' })
  const pastProject = Boolean(projectDeadline && due && due > projectDeadline)

  useEffect(() => setFocus('title'), [setFocus])

  const submit = handleSubmit(async ({ assignee_id, start_date, due_date, ...values }) => {
    try {
      await onSave({
        ...values,
        assignee_id: assignee_id ? Number(assignee_id) : null,
        start_date: start_date || null,
        due_date: due_date || null,
      })
    } catch (error) {
      const message = applyApiError(error, setError, [...FIELDS])
      if (message) setError('root', { message })
    }
  })

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="space-y-5">
      <TextField
        label="Título"
        autoComplete="off"
        maxLength={150}
        error={errors.title?.message}
        {...register('title', { validate: (value) => value.trim() !== '' || 'Informe o título.' })}
      />
      <SelectField
        label="Responsável"
        hint={canAssign ? undefined : 'Quem lidera ou coordena o projeto pode trocar.'}
        aria-disabled={!canAssign}
        error={errors.assignee_id?.message}
        {...register('assignee_id')}
      >
        {(canAssign || !current) && <option value="">Sem responsável</option>}
        {(canAssign ? people : [current]).map(
          (person) =>
            person && (
              <option key={person.id} value={person.id}>
                {person.full_name}
              </option>
            ),
        )}
      </SelectField>
      <TextField
        label="Prazo"
        type="date"
        hint={
          pastProject
            ? `Depois do prazo do projeto, que é ${formatDate(projectDeadline ?? '')}.`
            : undefined
        }
        error={errors.due_date?.message}
        {...register('due_date')}
      />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Início previsto"
          type="date"
          error={errors.start_date?.message}
          {...register('start_date')}
        />
        <SelectField label="Prioridade" {...register('priority')}>
          {Object.entries(PRIORITIES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      </div>
      <TextAreaField
        label="Descrição"
        rows={5}
        maxLength={5000}
        error={errors.description?.message}
        {...register('description')}
      />
      {errors.root && <Message tone="danger">{errors.root.message}</Message>}
      <DialogFooter submitLabel={submitLabel} pending={formState.isSubmitting} onClose={onClose} />
    </form>
  )
}
