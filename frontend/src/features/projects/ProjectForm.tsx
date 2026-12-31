import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'

import { Button } from '@/components/ui/Button'
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Message } from '@/components/ui/Message'
import { useCategories } from '@/features/categories/api'
import { applyApiError } from '@/lib/form-errors'

import type { Project, ProjectInput } from './api'
import { PRIORITIES, type Priority } from './labels'

const FIELDS = [
  'name',
  'objective',
  'problem',
  'description',
  'notes',
  'category',
  'priority',
  'planned_start',
  'planned_end',
] as const

/** Campos vazios são texto na tela e `null` na API. */
type Values = Record<(typeof FIELDS)[number], string> & { priority: Priority }

export type InitialProject = Pick<Project, (typeof FIELDS)[number]>

function toValues(project?: InitialProject): Values {
  return {
    name: project?.name ?? '',
    objective: project?.objective ?? '',
    problem: project?.problem ?? '',
    description: project?.description ?? '',
    notes: project?.notes ?? '',
    category: String(project?.category?.id ?? ''),
    priority: project?.priority ?? 'medium',
    planned_start: project?.planned_start ?? '',
    planned_end: project?.planned_end ?? '',
  }
}

const toInput = (values: Values): ProjectInput => ({
  ...values,
  category: Number(values.category) || null,
  planned_start: values.planned_start || null,
  planned_end: values.planned_end || null,
})

const required = (message: string) => ({
  validate: (value: string) => value.trim() !== '' || message,
})

type Props = {
  /** O projeto em edição ou o que a ideia já preenche. */
  initial?: InitialProject
  submitLabel: string
  cancelTo: string
  onSubmit: (input: ProjectInput) => Promise<void>
}

export function ProjectForm({ initial, submitLabel, cancelTo, onSubmit }: Props) {
  // A categoria atual continua na lista mesmo que tenha sido desativada.
  const [current] = useState(initial?.category)
  const categories = useCategories()
  const options = (categories.data ?? []).filter(
    ({ id, is_active }) => is_active && id !== current?.id,
  )
  if (current) options.unshift(current)

  const { register, handleSubmit, setError, getValues, formState } = useForm<Values>({
    defaultValues: toValues(initial),
  })
  const { errors } = formState

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(toInput(values))
    } catch (error) {
      const message = applyApiError(error, setError, [...FIELDS])
      if (message) setError('root', { message })
    }
  })

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="max-w-2xl space-y-6">
      <TextField
        label="Nome"
        autoComplete="off"
        maxLength={150}
        error={errors.name?.message}
        {...register('name', required('Informe o nome.'))}
      />
      <TextAreaField
        label="Objetivo"
        hint="O que muda quando o projeto terminar."
        maxLength={2000}
        error={errors.objective?.message}
        {...register('objective', required('Informe o objetivo.'))}
      />
      <TextAreaField
        label="Problema que resolve (opcional)"
        maxLength={2000}
        error={errors.problem?.message}
        {...register('problem')}
      />
      <TextAreaField
        label="Descrição (opcional)"
        rows={5}
        maxLength={5000}
        error={errors.description?.message}
        {...register('description')}
      />
      <div className="grid gap-6 sm:grid-cols-2">
        <SelectField label="Prioridade" error={errors.priority?.message} {...register('priority')}>
          {Object.entries(PRIORITIES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <SelectField
          // As opções chegam depois do formulário; sem recriar o campo, a escolha não apareceria.
          key={categories.isSuccess ? 'pronta' : 'carregando'}
          label="Categoria (opcional)"
          error={errors.category?.message}
          {...register('category')}
        >
          <option value="">Sem categoria</option>
          {options.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Início previsto (opcional)"
          type="date"
          error={errors.planned_start?.message}
          {...register('planned_start')}
        />
        <TextField
          label="Prazo (opcional)"
          type="date"
          error={errors.planned_end?.message}
          {...register('planned_end', {
            validate: (end) => {
              const start = getValues('planned_start')
              // Datas no formato AAAA-MM-DD se comparam como texto.
              return (
                !end ||
                !start ||
                end >= start ||
                'O prazo não pode ser anterior ao início previsto.'
              )
            },
          })}
        />
      </div>
      <TextAreaField
        label="Observações (opcional)"
        maxLength={5000}
        error={errors.notes?.message}
        {...register('notes')}
      />
      {errors.root && <Message tone="danger">{errors.root.message}</Message>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <Link
          to={cancelTo}
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-control bg-surface px-4 text-sm font-semibold transition-colors hover:border-accent hover:bg-accent-soft"
        >
          Cancelar
        </Link>
        <Button type="submit" pending={formState.isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
