import { useMutation } from '@tanstack/react-query'
import { useId, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { TextAreaField } from '@/components/ui/Field'
import { Message } from '@/components/ui/Message'
import type { Schemas } from '@/lib/api/client'
import { formatDateTime } from '@/lib/format'

type Comment = Schemas['CommentOutput']
export type CommentEdit = { id: number; body: string }
/** Vêm da tarefa ou da ideia, que atualizam os próprios dados. */
type Actions = {
  add: (body: string) => Promise<unknown>
  edit: (edit: CommentEdit) => Promise<unknown>
  remove: (id: number) => Promise<unknown>
}
type Props = { comments: readonly Comment[]; canComment: boolean; actions: Actions }

const LINK = 'min-h-9 text-sm font-medium text-ink-muted hover:underline'

export function Comments({ comments, canComment, actions }: Props) {
  const titleId = useId()
  const add = useMutation({ mutationFn: actions.add })
  const [draft, setDraft] = useState('')

  return (
    <section aria-labelledby={titleId}>
      <h3 id={titleId} className="font-semibold">
        Comentários
      </h3>
      {comments.length === 0 ? (
        <p className="mt-1.5 text-sm text-ink-muted">Nenhum comentário.</p>
      ) : (
        <ul className="mt-1 divide-y divide-line">
          {comments.map((comment) => (
            <CommentItem key={comment.id} comment={comment} actions={actions} />
          ))}
        </ul>
      )}
      {canComment && (
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (draft.trim()) add.mutate(draft, { onSuccess: () => setDraft('') })
          }}
        >
          <TextAreaField
            label="Novo comentário"
            maxLength={5000}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          {add.isError && <Message tone="danger">{add.error.message}</Message>}
          <Button type="submit" variant="secondary" pending={add.isPending}>
            Comentar
          </Button>
        </form>
      )}
    </section>
  )
}

function CommentItem({ comment, actions }: { comment: Comment; actions: Actions }) {
  const { id, author, body, created_at, edited_at, allowed_actions } = comment
  const [mode, setMode] = useState<'read' | 'edit' | 'delete'>('read')
  const [draft, setDraft] = useState(body)
  const edit = useMutation({ mutationFn: actions.edit })
  const remove = useMutation({ mutationFn: actions.remove })
  const error = edit.error ?? remove.error
  const back = () => setMode('read')

  return (
    <li className="py-3 text-sm">
      <p>
        <span className="font-semibold">{author.full_name}</span>{' '}
        <span className="text-ink-muted">
          <time dateTime={created_at}>{formatDateTime(created_at)}</time>
          {edited_at && ', editado'}
        </span>
      </p>
      {mode === 'edit' ? (
        <form
          className="mt-2 space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (draft.trim()) edit.mutate({ id, body: draft }, { onSuccess: back })
          }}
        >
          <TextAreaField
            label="Editar comentário"
            autoFocus
            maxLength={5000}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="flex gap-3">
            <Button type="submit" pending={edit.isPending}>
              Salvar comentário
            </Button>
            <Button variant="secondary" onClick={back}>
              Voltar
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-1 whitespace-pre-line break-words">{body}</p>
      )}
      {mode === 'read' && allowed_actions.length > 0 && (
        <div className="flex gap-4">
          {allowed_actions.includes('edit') && (
            <button
              type="button"
              className={LINK}
              onClick={() => {
                setDraft(body)
                setMode('edit')
              }}
            >
              Editar <span className="sr-only">comentário</span>
            </button>
          )}
          <button type="button" className={LINK} onClick={() => setMode('delete')}>
            Excluir <span className="sr-only">comentário de {author.full_name}</span>
          </button>
        </div>
      )}
      {mode === 'delete' && (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button
            autoFocus
            variant="danger"
            pending={remove.isPending}
            onClick={() => remove.mutate(id)}
          >
            Excluir comentário
          </Button>
          <Button variant="secondary" onClick={back}>
            Voltar
          </Button>
        </div>
      )}
      {error && (
        <div className="mt-2">
          <Message tone="danger">{error.message}</Message>
        </div>
      )}
    </li>
  )
}
