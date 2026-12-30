import { useId, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { CONTROL } from '@/components/ui/Field'
import { formatDateTime } from '@/lib/format'

import type { AccessLink } from './api'

type Props = { name: string; link: AccessLink; onClose: () => void }

export function AccessLinkPanel({ name, link, onClose }: Props) {
  const id = useId()
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')
  const url = window.location.origin + link.path

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopy('copied')
    } catch {
      setCopy('failed') // sem HTTPS ou sem permissão do navegador
    }
  }

  return (
    <div>
      <p>
        Envie este link só para {name}. Quem o abrir define a senha da conta. Ele funciona uma vez e
        vale até <time dateTime={link.expires_at}>{formatDateTime(link.expires_at)}</time>.
      </p>
      <label htmlFor={id} className="mt-5 mb-1.5 block text-sm font-medium">
        Link de acesso
      </label>
      <input
        id={id}
        readOnly
        value={url}
        onFocus={(event) => event.target.select()}
        className={CONTROL}
      />
      <p role="status" className="mt-1.5 min-h-5 text-sm text-ink-muted">
        {copy === 'copied' && 'Link copiado.'}
        {copy === 'failed' && 'O navegador não permitiu copiar. Selecione o link e copie.'}
      </p>
      <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose}>
          Concluir
        </Button>
        <Button onClick={() => void copyLink()}>Copiar link</Button>
      </div>
    </div>
  )
}
