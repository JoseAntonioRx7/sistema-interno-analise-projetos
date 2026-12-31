import { useState } from 'react'
import { useForm } from 'react-hook-form'

import { Dialog } from '@/components/ui/Dialog'
import { DialogFooter } from '@/components/ui/DialogFooter'
import { TextAreaField } from '@/components/ui/Field'
import { Message } from '@/components/ui/Message'
import { applyApiError } from '@/lib/form-errors'

import { useCreateIdea, useDeleteIdea, useRejectIdea, useUpdateIdea, type Idea } from './api'
import { IdeaForm } from './IdeaForm'

type NewIdeaProps = { onClose: () => void; onCreated: (idea: Idea) => void }

export function NewIdeaDialog({ onClose, onCreated }: NewIdeaProps) {
  const create = useCreateIdea()
  return (
    <Dialog
      side
      title="Nova ideia"
      description="Três campos bastam para registrar. O resto pode vir depois."
      onClose={onClose}
    >
      <IdeaForm
        submitLabel="Registrar ideia"
        onSave={async (values) => onCreated(await create.mutateAsync(values))}
        onClose={onClose}
      />
    </Dialog>
  )
}

type Props = { idea: Idea; onClose: () => void; onDone: (message: string) => void }

export function EditIdeaDialog({ idea, onClose, onDone }: Props) {
  const update = useUpdateIdea(idea.id)
  // A versão de quando a edição começou. Se a ideia mudar no meio, o servidor recusa.
  const [version] = useState(idea.version)
  return (
    <Dialog side title="Editar ideia" onClose={onClose}>
      <IdeaForm
        idea={idea}
        submitLabel="Salvar ideia"
        onSave={async (values) => {
          await update.mutateAsync({ ...values, version })
          onDone('Ideia atualizada.')
        }}
        onClose={onClose}
      />
    </Dialog>
  )
}

export function RejectIdeaDialog({ idea, onClose, onDone }: Props) {
  const reject = useRejectIdea(idea.id)
  const { register, handleSubmit, setError, formState } = useForm({ defaultValues: { reason: '' } })
  const { errors } = formState

  const submit = handleSubmit(async ({ reason }) => {
    try {
      await reject.mutateAsync(reason)
      onDone('Ideia rejeitada.')
    } catch (error) {
      const message = applyApiError(error, setError, ['reason'])
      if (message) setError('root', { message })
    }
  })

  return (
    <Dialog
      title="Rejeitar esta ideia?"
      description="A justificativa fica visível para todos. A ideia pode voltar para avaliação."
      onClose={onClose}
    >
      <form onSubmit={(event) => void submit(event)} noValidate className="space-y-5">
        <TextAreaField
          label="Justificativa"
          maxLength={1000}
          error={errors.reason?.message}
          {...register('reason', {
            validate: (value) => value.trim() !== '' || 'Informe a justificativa.',
          })}
        />
        {errors.root && <Message tone="danger">{errors.root.message}</Message>}
        <DialogFooter
          submitLabel="Rejeitar ideia"
          pending={formState.isSubmitting}
          danger
          onClose={onClose}
        />
      </form>
    </Dialog>
  )
}

export function DeleteIdeaDialog({ idea, onClose, onDone }: Props) {
  const remove = useDeleteIdea(idea.id)
  return (
    <Dialog
      title="Excluir esta ideia?"
      description="Só para registros feitos por engano. Ela sai do sistema com os comentários, e não há como trazê-la de volta por aqui."
      onClose={onClose}
    >
      <div className="space-y-5">
        {remove.isError && <Message tone="danger">{remove.error.message}</Message>}
        <DialogFooter
          submitLabel="Excluir ideia"
          danger
          pending={remove.isPending}
          onClose={onClose}
          onConfirm={() =>
            remove.mutate(undefined, { onSuccess: () => onDone(`“${idea.title}” foi excluída.`) })
          }
        />
      </div>
    </Dialog>
  )
}
