import { X } from 'lucide-react'
import { Dialog as Radix } from 'radix-ui'
import type { ReactNode } from 'react'

type DialogProps = {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
}

/** Em um formulário, começa pelo primeiro campo, e não pelo botão de fechar. */
function focusFirstField(event: Event) {
  const dialog = event.currentTarget as HTMLElement
  const field = dialog.querySelector<HTMLElement>('input, select, textarea')
  if (!field) return
  event.preventDefault()
  field.focus()
}

/** Aberto enquanto estiver montado. Foco, Esc e leitura por voz ficam com o Radix. */
export function Dialog({ title, description, onClose, children }: DialogProps) {
  return (
    <Radix.Root open onOpenChange={(open) => !open && onClose()}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 animate-fade bg-ink/40" />
        <Radix.Content
          onOpenAutoFocus={focusFirstField}
          {...(description ? {} : { 'aria-describedby': undefined })}
          className="fixed inset-x-0 bottom-0 max-h-[92dvh] animate-rise overflow-y-auto rounded-t-lg bg-surface p-6 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-full sm:max-w-lg sm:-translate-1/2 sm:rounded-lg sm:p-8"
        >
          <div className="flex items-start justify-between gap-4">
            <Radix.Title className="text-lg font-semibold tracking-tight">{title}</Radix.Title>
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
