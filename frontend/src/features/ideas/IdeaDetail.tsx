import { useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { SelectField } from '@/components/ui/Field'
import { LoadError } from '@/components/ui/LoadError'
import { Message } from '@/components/ui/Message'
import { ActivityList } from '@/features/activity/ActivityList'
import { Comments } from '@/features/comments/Comments'
import { ApiError } from '@/lib/api/client'
import { formatDay } from '@/lib/format'

import {
  useApproveIdea,
  useEvaluateIdea,
  useIdea,
  useIdeaActivity,
  useIdeaComments,
  type Idea,
} from './api'
import { DeleteIdeaDialog, EditIdeaDialog, RejectIdeaDialog } from './dialogs'
import { IDEA_STATUSES, POTENTIALS, type Potential } from './labels'

type Props = {
  /** Avisa o que aconteceu; sem texto, só limpa o aviso anterior. */
  announce: (message: string | null) => void
  onDeleted: (message: string) => void
}

export function IdeaDetail({ id, ...props }: Props & { id: number }) {
  const { data: idea, error, refetch } = useIdea(id)

  // Vem antes dos dados: a ideia em memória pode ter acabado de ser excluída.
  if (error instanceof ApiError && error.status === 404) {
    return (
      <>
        <h2 className="text-lg font-semibold tracking-tight">Ideia não encontrada</h2>
        <p className="mt-2 text-ink-muted">Ela pode ter sido excluída.</p>
      </>
    )
  }
  if (idea) return <IdeaView idea={idea} {...props} />
  if (error) return <LoadError error={error} onRetry={() => void refetch()} />
  return <p className="text-ink-muted">Carregando a ideia…</p>
}

function IdeaView({ idea, announce, onDeleted }: Props & { idea: Idea }) {
  const [dialog, setDialog] = useState<'edit' | 'reject' | 'delete' | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const commenting = useIdeaComments(idea.id)
  const { label, tone } = IDEA_STATUSES[idea.status]
  const texts = [
    ['Problema identificado', idea.problem],
    ['Solução proposta', idea.proposed_solution],
    ['Benefícios esperados', idea.expected_benefits],
  ] as const

  const open = (next: typeof dialog) => {
    announce(null)
    setDialog(next)
  }
  const dialogProps = {
    idea,
    onClose: () => setDialog(null),
    onDone: (message: string) => {
      setDialog(null)
      announce(message)
    },
  }
  return (
    <article className="space-y-8">
      <title>{`${idea.title} | Gestão de Projetos`}</title>
      <header>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="min-w-0 text-lg font-semibold tracking-tight break-words">{idea.title}</h2>
          <Badge tone={tone}>{label}</Badge>
        </div>
        <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-muted">
          <span>
            {idea.author.full_name},{' '}
            <time dateTime={idea.created_at}>{formatDay(idea.created_at)}</time>
          </span>
          {idea.category && <span>{idea.category.name}</span>}
          {idea.potential && <span>Potencial {POTENTIALS[idea.potential].toLowerCase()}</span>}
        </p>
      </header>

      <Decision idea={idea} />

      <div className="space-y-6">
        <p className="max-w-prose whitespace-pre-line break-words">{idea.description}</p>
        {texts.map(
          ([title, text]) =>
            text && (
              <section key={title}>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1.5 max-w-prose whitespace-pre-line break-words">{text}</p>
              </section>
            ),
        )}
      </div>

      <Actions idea={idea} announce={announce} onOpen={open} />

      <Comments
        comments={idea.comments}
        canComment={idea.allowed_actions.includes('comment')}
        actions={commenting}
      />
      {showHistory ? (
        <section>
          <h3 className="mb-3 font-semibold">Histórico</h3>
          <IdeaHistory id={idea.id} />
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setShowHistory(true)}
          className="min-h-11 text-sm font-semibold text-accent hover:underline"
        >
          Ver histórico da ideia
        </button>
      )}

      {dialog === 'edit' && <EditIdeaDialog {...dialogProps} />}
      {dialog === 'reject' && <RejectIdeaDialog {...dialogProps} />}
      {dialog === 'delete' && <DeleteIdeaDialog {...dialogProps} onDone={onDeleted} />}
    </article>
  )
}

const IdeaHistory = ({ id }: { id: number }) => <ActivityList activity={useIdeaActivity(id)} />

/** Quem decidiu, quando e por quê. Na convertida, também o projeto que ela gerou. */
function Decision({ idea }: { idea: Idea }) {
  if (!idea.evaluated_by || !idea.evaluated_at) return null
  return (
    <div className="border-l-2 border-control pl-4 text-sm">
      {idea.decision_reason && (
        <p className="mb-1 whitespace-pre-line break-words">{idea.decision_reason}</p>
      )}
      {idea.status === 'converted' && (
        <p className="mb-1 break-words">
          {idea.project ? (
            <>
              Virou o projeto{' '}
              <Link
                to={`/projetos/${idea.project.id}`}
                className="font-medium text-accent underline"
              >
                {idea.project.name}
              </Link>
              .
            </>
          ) : (
            'Virou um projeto, que foi excluído depois.'
          )}
        </p>
      )}
      <p className="text-ink-muted">
        {idea.status === 'rejected' ? 'Rejeitada' : 'Aprovada'} por {idea.evaluated_by.full_name} em{' '}
        <time dateTime={idea.evaluated_at}>{formatDay(idea.evaluated_at)}</time>
      </p>
    </div>
  )
}

type ActionsProps = {
  idea: Idea
  announce: Props['announce']
  onOpen: (dialog: 'edit' | 'reject' | 'delete') => void
}

function Actions({ idea, announce, onOpen }: ActionsProps) {
  const navigate = useNavigate()
  const evaluate = useEvaluateIdea(idea.id)
  // Fica aqui, e não no bloco de avaliação: ele sai da tela assim que a ideia é aprovada.
  const approve = useApproveIdea(idea.id)
  const can = (action: Idea['allowed_actions'][number]) => idea.allowed_actions.includes(action)
  const error = evaluate.error ?? approve.error
  if (!can('edit')) return null

  return (
    <div className="space-y-4">
      {error && <Message tone="danger">{error.message}</Message>}
      {can('approve') && (
        <Verdict
          potential={idea.potential}
          pending={approve.isPending}
          onApprove={(potential) => {
            announce(null)
            approve.mutate(potential, { onSuccess: () => announce('Ideia aprovada.') })
          }}
          onReject={() => onOpen('reject')}
        />
      )}
      <div className="flex flex-wrap gap-3">
        {can('convert') && (
          <Button onClick={() => void navigate(`/ideias/${idea.id}/converter`)}>
            Converter em projeto
          </Button>
        )}
        {can('evaluate') && (
          <Button
            variant={idea.status === 'new' ? 'primary' : 'secondary'}
            pending={evaluate.isPending}
            onClick={() => {
              announce(null)
              evaluate.mutate(undefined, { onSuccess: () => announce('Ideia em avaliação.') })
            }}
          >
            {idea.status === 'new' ? 'Avaliar ideia' : 'Avaliar novamente'}
          </Button>
        )}
        <Button variant="secondary" onClick={() => onOpen('edit')}>
          Editar ideia
        </Button>
        {can('delete') && (
          <button
            type="button"
            onClick={() => onOpen('delete')}
            className="min-h-11 px-2 text-sm font-medium text-danger hover:underline"
          >
            Excluir ideia
          </button>
        )}
      </div>
    </div>
  )
}

type VerdictProps = {
  potential: Potential | null
  pending: boolean
  onApprove: (potential: Potential) => void
  onReject: () => void
}

/** Aprovar pede o potencial, que é de quem avalia (RN-31). Rejeitar pede a justificativa. */
function Verdict({ pending, onApprove, onReject, ...props }: VerdictProps) {
  const [potential, setPotential] = useState<Potential | ''>(props.potential ?? '')
  const [missing, setMissing] = useState(false)

  return (
    <form
      className="space-y-4 rounded-md bg-canvas p-5"
      onSubmit={(event) => {
        event.preventDefault()
        setMissing(!potential)
        if (potential) onApprove(potential)
      }}
    >
      <SelectField
        label="Potencial"
        hint="Necessário para aprovar."
        error={missing ? 'Escolha o potencial.' : undefined}
        value={potential}
        onChange={(event) => {
          setPotential(event.target.value as Potential | '')
          setMissing(false)
        }}
      >
        <option value="">Escolha</option>
        {Object.entries(POTENTIALS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" pending={pending}>
          Aprovar ideia
        </Button>
        <Button variant="secondary" onClick={onReject}>
          Rejeitar ideia
        </Button>
      </div>
    </form>
  )
}
