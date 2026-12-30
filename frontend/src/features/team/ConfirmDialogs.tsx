import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Message } from '@/components/ui/Message'

import { AccessLinkPanel } from './AccessLinkPanel'
import { useCreateAccessLink, type User } from './api'

type Props = { user: User; onClose: () => void }

export function AccessLinkDialog({ user, onClose }: Props) {
  const create = useCreateAccessLink()
  const invited = user.status === 'invited'
  const title = invited ? 'Gerar novo convite' : 'Redefinir senha'

  if (create.data) {
    return (
      <Dialog title="Link criado" onClose={onClose}>
        <AccessLinkPanel name={user.full_name} link={create.data} onClose={onClose} />
      </Dialog>
    )
  }
  return (
    <Dialog
      title={title}
      description={
        invited
          ? `O convite anterior de ${user.full_name} deixa de funcionar.`
          : `Você recebe um link para enviar a ${user.full_name}. A senha atual continua valendo até o link ser usado.`
      }
      onClose={onClose}
    >
      {create.isError && <Message tone="danger">{create.error.message}</Message>}
      <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button pending={create.isPending} onClick={() => create.mutate(user.id)}>
          Gerar link
        </Button>
      </div>
    </Dialog>
  )
}
