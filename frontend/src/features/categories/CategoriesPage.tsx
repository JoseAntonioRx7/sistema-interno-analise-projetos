import { useState } from 'react'
import { useForm } from 'react-hook-form'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { TextField } from '@/components/ui/Field'
import { LoadError } from '@/components/ui/LoadError'
import { Message } from '@/components/ui/Message'
import { applyApiError } from '@/lib/form-errors'

import { useCategories, useSaveCategory, type Category } from './api'

const LINK_BUTTON = 'min-h-11 text-sm font-medium text-accent hover:underline disabled:opacity-60'

export function CategoriesPage() {
  const categories = useCategories()
  const toggle = useSaveCategory()
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const open = (target: Category | 'new') => {
    setNotice(null)
    toggle.reset()
    setEditing(target)
  }

  return (
    <>
      <title>Categorias | Gestão de Projetos</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Categorias</h1>
        <Button onClick={() => open('new')}>Nova categoria</Button>
      </div>
      <p className="mt-2 max-w-prose text-ink-muted">
        Servem para agrupar e filtrar projetos. Uma categoria desativada continua nos projetos que
        já a usam, mas não aparece em novas escolhas.
      </p>

      <div className="mt-6 space-y-6">
        {notice && <Message tone="success">{notice}</Message>}
        {toggle.isError && <Message tone="danger">{toggle.error.message}</Message>}
        {categories.isPending && <p className="text-ink-muted">Carregando as categorias…</p>}
        {categories.isError && !categories.data && (
          <LoadError error={categories.error} onRetry={() => void categories.refetch()} />
        )}
        {categories.data?.length === 0 && (
          <p className="text-ink-muted">Nenhuma categoria cadastrada.</p>
        )}
        {categories.data && categories.data.length > 0 && (
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {categories.data.map((category) => (
              <li
                key={category.id}
                className="flex flex-wrap items-center gap-x-5 px-4 py-2 sm:px-5"
              >
                <span className="mr-auto flex min-h-11 items-center gap-3 font-medium break-words">
                  {category.name}
                  {!category.is_active && <Badge tone="neutral">Desativada</Badge>}
                </span>
                <span className="flex gap-x-5">
                  <button
                    type="button"
                    className={LINK_BUTTON}
                    aria-label={`Renomear ${category.name}`}
                    onClick={() => open(category)}
                  >
                    Renomear
                  </button>
                  <button
                    type="button"
                    className={LINK_BUTTON}
                    disabled={toggle.isPending}
                    aria-label={`${category.is_active ? 'Desativar' : 'Reativar'} ${category.name}`}
                    onClick={() => {
                      setNotice(null)
                      toggle.mutate({ ...category, is_active: !category.is_active })
                    }}
                  >
                    {category.is_active ? 'Desativar' : 'Reativar'}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing && (
        <CategoryDialog
          category={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(category) => {
            setNotice(`Categoria ${category.name} salva.`)
            setEditing(null)
          }}
        />
      )}
    </>
  )
}

type DialogProps = {
  category: Category | null
  onClose: () => void
  onSaved: (category: Category) => void
}

function CategoryDialog({ category, onClose, onSaved }: DialogProps) {
  const save = useSaveCategory()
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: { name: category?.name ?? '' },
  })
  const { errors } = formState

  const submit = handleSubmit(async ({ name }) => {
    try {
      const is_active = category?.is_active ?? true
      onSaved(await save.mutateAsync({ id: category?.id, name, is_active }))
    } catch (error) {
      const message = applyApiError(error, setError, ['name'])
      if (message) setError('root', { message })
    }
  })

  return (
    <Dialog title={category ? 'Renomear categoria' : 'Nova categoria'} onClose={onClose}>
      <form onSubmit={(event) => void submit(event)} noValidate className="space-y-5">
        <TextField
          label="Nome"
          autoComplete="off"
          maxLength={60}
          error={errors.name?.message}
          {...register('name', { validate: (value) => value.trim() !== '' || 'Informe o nome.' })}
        />
        {errors.root && <Message tone="danger">{errors.root.message}</Message>}
        <div className="flex justify-end">
          <Button type="submit" pending={formState.isSubmitting} className="w-full sm:w-auto">
            Salvar categoria
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
