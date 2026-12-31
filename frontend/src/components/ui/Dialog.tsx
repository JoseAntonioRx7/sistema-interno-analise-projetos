import { X } from 'lucide-react'
import { Dialog as Radix } from 'radix-ui'
import type { ReactNode } from 'react'

type DialogProps = {
  title: string
  description?: string
  /** Painel na lateral, para não perder de vista o que está atrás. */
  side?: boolean
  onClose: () => void
  children: ReactNode
}

/** Em um painel, começa pelo título: há o que ler antes de mexer em um campo. */
function focusPanel(event: Event) {
  event.preventDefault()
  ;(event.currentTarget as HTMLElement).focus()
}

/** Em um formulário, começa pelo primeiro campo, e não pelo botão de fechar. */
function focusFirstField(event: Event) {
  const dialog = event.currentTarget as HTMLElement
  const field = dialog.querySelector<HTMLElement>('input, select, textarea')
  if (!field) return
  event.preventDefault()
  field.focus()
}

const CENTER =
  'inset-x-0 bottom-0 max-h-[92dvh] animate-rise rounded-t-lg sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-full sm:max-w-lg sm:-translate-1/2 sm:rounded-lg'
const SIDE = 'inset-y-0 right-0 w-full animate-slide outline-none sm:max-w-lg'

/** Aberto enquanto estiver montado. Foco, Esc e leitura por voz ficam com o Radix. */
export function Dialog({ title, description, side = false, onClose, children }: DialogProps) {
  return (
    <Radix.Root open onOpenChange={(open) => !open && onClose()}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 animate-fade bg-ink/40" />
        <Radix.Content
          onOpenAutoFocus={side ? focusPanel : focusFirstField}
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={`fixed overflow-y-auto bg-surface p-6 sm:p-8 ${side ? SIDE : CENTER}`}
        >
          <div className="flex items-start justify-between gap-4">
            <Radix.Title className="min-w-0 text-lg font-semibold tracking-tight break-words">
              {title}
            </Radix.Title>
            <Radix.Close
              aria-label="Fechar"
              className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-canvas"
            >
              <X aria-hidden="true" className="size-5" />
            </Radix.Close>
          </div>
          {description && (
            <Radix.Description className="mt-1 text-ink-muted">{description}</Radix.Description>
          )}
          <div className="mt-6">{children}</div>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  )
}
