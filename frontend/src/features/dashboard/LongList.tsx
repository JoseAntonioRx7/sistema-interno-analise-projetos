import { useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/Button'

const SHOWN = 6
/** Por um ou dois itens, não vale o botão. */
const TOLERANCE = 2

type LongListProps<T> = {
  /** A API corta listas muito longas e informa quantos itens há ao todo. */
  list: { count: number; results: T[] }
  empty: string
  className: string
  children: (item: T) => ReactNode
}

/** Começa curta, para caber na tela, e se abre a pedido. */
export function LongList<T>({ list, empty, className, children }: LongListProps<T>) {
  const [open, setOpen] = useState(false)
  const { count, results } = list
  const long = results.length > SHOWN + TOLERANCE
  if (count === 0) return <p className="mt-3 text-sm text-ink-muted">{empty}</p>
  return (
    <>
      <ul className={`mt-3 divide-y divide-line ${className}`}>
        {(long && !open ? results.slice(0, SHOWN) : results).map(children)}
      </ul>
      {long && (
        <Button variant="secondary" className="mt-3" onClick={() => setOpen(!open)}>
          {open ? 'Mostrar menos' : `Mostrar mais ${results.length - SHOWN}`}
        </Button>
      )}
      {open && count > results.length && (
        <p className="mt-3 text-sm text-ink-muted">
          Mostrando {results.length} de {count}. Use os filtros para ver os demais.
        </p>
      )}
    </>
  )
}

export const PANEL = 'rounded-lg border border-line bg-surface'
