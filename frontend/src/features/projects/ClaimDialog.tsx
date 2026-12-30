import { Link } from 'react-router'

import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { DialogFooter } from '@/components/ui/DialogFooter'
import { Message } from '@/components/ui/Message'
import { useMe } from '@/features/auth/api'
import { ApiError } from '@/lib/api/client'
import { formatDate } from '@/lib/format'

import { usePeople, useProjects, useTransition, type ProjectSummary } from './api'
import { leads } from './labels'

type Props = {
  project: ProjectSummary
  onClose: () => void
  onClaimed: (message: string) => void
}

export function ClaimDialog({ project, onClose, onClaimed }: Props) {
  const { data: me } = useMe()
  const people = usePeople()
  const claim = useTransition(project.id)
  const leading = people.data?.find(({ id }) => id === me?.id)?.leading ?? 0

  if (claim.error instanceof ApiError && claim.error.code === 'project_already_claimed') {
    return <AlreadyClaimed message={claim.error.message} projectId={project.id} onClose={onClose} />
  }
  return (
    <Dialog
      title={`Assumir ${project.name}?`}
      description="Você passa a ser o líder, e o projeto entra em andamento agora. Se não puder continuar, é possível devolvê-lo com uma justificativa."
      onClose={onClose}
    >
      <div className="space-y-5">
        <p className="text-sm">
          {project.planned_end
            ? `O prazo é ${formatDate(project.planned_end)}.`
            : 'O projeto ainda não tem prazo.'}
          {leading > 0 && ` Você já ${leads(leading)} em curso.`}
        </p>
        {claim.isError && <Message tone="danger">{claim.error.message}</Message>}
        <DialogFooter
          submitLabel="Assumir projeto"
          pending={claim.isPending}
          onClose={onClose}
          onConfirm={() =>
            claim.mutate(
              { action: 'claim', reason: '', leader_id: 0 },
              { onSuccess: () => onClaimed('Você assumiu o projeto. Ele está em andamento.') },
            )
          }
        />
      </div>
    </Dialog>
  )
}

/** Quantos projetos o aviso sugere; os demais ficam na aba Disponíveis. */
const SHOWN = 5

type AlreadyClaimedProps = { message: string; projectId: number; onClose: () => void }

/** Alguém chegou antes: diz quem foi e aponta o que ainda está livre (RN-04). */
function AlreadyClaimed({ message, projectId, onClose }: AlreadyClaimedProps) {
  const available = useProjects({ status: 'available' })
  const others = available.data?.results.filter(({ id }) => id !== projectId) ?? []

  return (
    <Dialog title="Não foi possível assumir" description={message} onClose={onClose}>
      {others.length > 0 ? (
        <>
          <p className="text-sm font-medium">Estes continuam disponíveis:</p>
          <ul className="mt-1 divide-y divide-line">
            {others.slice(0, SHOWN).map(({ id, name }) => (
              <li key={id}>
                <Link
                  to={`/projetos/${id}`}
                  onClick={onClose}
                  className="flex min-h-11 items-center font-medium break-words text-accent hover:underline"
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
          {others.length > SHOWN && (
            <Link
              to="/projetos?disponiveis=1"
              onClick={onClose}
              className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-accent underline"
            >
              Ver todos os disponíveis
            </Link>
          )}
        </>
      ) : (
        <p className="text-sm text-ink-muted">
          {available.isFetching
            ? 'Procurando outros projetos…'
            : 'Não há outros projetos disponíveis no momento.'}
        </p>
      )}
      <div className="mt-6 flex justify-end">
        <Button variant="secondary" onClick={onClose} className="w-full sm:w-auto">
          Fechar
        </Button>
      </div>
    </Dialog>
  )
}
