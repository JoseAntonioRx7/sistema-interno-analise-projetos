import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'

import { DialogFooter } from '@/components/ui/DialogFooter'
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Message } from '@/components/ui/Message'
import { useCategories } from '@/features/categories/api'
import { applyApiError } from '@/lib/form-errors'

import type { Idea, IdeaInput } from './api'

type Props = {
  idea?: Idea
  submitLabel: string
  onSave: (values: IdeaInput) => Promise<unknown>
  onClose: () => void
}

const FIELDS = [
  'title',
  'description',
  'problem',
  'proposed_solution',
  'expected_benefits',
  'category',
] as const

const required = (message: string) => ({
  validate: (value: string) => value.trim() !== '' || message,
})

/** Três campos bastam para registrar. O resto aparece só para quem quiser detalhar. */
export function IdeaForm({ idea, submitLabel, onSave, onClose }: Props) {
  const [detailed, setDetailed] = useState(idea !== undefined)
  const { register, handleSubmit, setError, setFocus, formState } = useForm({
    defaultValues: {
      title: idea?.title ?? '',
      description: idea?.description ?? '',
      problem: idea?.problem ?? '',
      proposed_solution: idea?.proposed_solution ?? '',
      expected_benefits: idea?.expected_benefits ?? '',
      category: String(idea?.category?.id ?? ''),
    },
  })
  const { errors } = formState
  // A categoria atual continua na lista mesmo que tenha sido desativada.
  const [current] = useState(idea?.category)
  const categories = useCategories()
  const options = (categories.data ?? []).filter(
    ({ id, is_active }) => is_active && id !== current?.id,
  )
  if (current) options.unshift(current)

  useEffect(() => setFocus('title'), [setFocus])

  const submit = handleSubmit(async (values) => {
    try {
      await onSave({ ...values, category: Number(values.category) || null })
    } catch (error) {
      const message = applyApiError(error, setError, [...FIELDS])
      if (message) setError('root', { message })
    }
  })

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="space-y-5">
      <TextField
        label="Nome"
        autoComplete="off"
        maxLength={150}
        error={errors.title?.message}
        {...register('title', required('Informe o nome.'))}
      />
      <TextAreaField
        label="Descrição"
        maxLength={2400}
        error={errors.description?.message}
        {...register('description', required('Descreva a ideia.'))}
      />
      <TextAreaField
        label="Problema identificado"
        maxLength={2000}
        error={errors.problem?.message}
        {...register('problem', required('Informe o problema.'))}
      />
      {detailed ? (
        <>
          <TextAreaField
            label="Solução proposta (opcional)"
            autoFocus={!idea}
            maxLength={2400}
            error={errors.proposed_solution?.message}
            {...register('proposed_solution')}
          />
          <TextAreaField
            label="Benefícios esperados (opcional)"
            maxLength={2000}
            error={errors.expected_benefits?.message}
            {...register('expected_benefits')}
          />
          <SelectField
            // As opções chegam depois do campo; sem recriá-lo, a escolha não apareceria.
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
        </>
      ) : (
        <button
          type="button"
          onClick={() => setDetailed(true)}
          className="min-h-11 text-left text-sm font-semibold text-accent hover:underline"
        >
          Adicionar solução, benefícios e categoria
        </button>
      )}
      {errors.root && <Message tone="danger">{errors.root.message}</Message>}
      <DialogFooter submitLabel={submitLabel} pending={formState.isSubmitting} onClose={onClose} />
    </form>
  )
}
