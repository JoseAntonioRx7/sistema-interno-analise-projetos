import { Button } from './Button'

type Props = {
  submitLabel: string
  pending: boolean
  danger?: boolean
  onClose: () => void
  /** Sem ela, o botão envia o formulário em volta. */
  onConfirm?: () => void
}

export function DialogFooter({ submitLabel, pending, danger, onClose, onConfirm }: Props) {
  return (
    <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
      <Button variant="secondary" onClick={onClose}>
        Voltar
      </Button>
      <Button
        type={onConfirm ? 'button' : 'submit'}
        variant={danger ? 'danger' : 'primary'}
        pending={pending}
        onClick={onConfirm}
      >
        {submitLabel}
      </Button>
    </div>
  )
}
