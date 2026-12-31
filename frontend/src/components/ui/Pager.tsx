import { Button } from './Button'

/** Definido pela API, em `apps/core/pagination.py`. */
const PAGE_SIZE = 25

type PagerProps = {
  page: number
  total: number
  /** O que está sendo contado, no plural. */
  noun: string
  onChange: (page: number) => void
}

export function Pager({ page, total, noun, onChange }: PagerProps) {
  if (total <= PAGE_SIZE) return null
  const first = (page - 1) * PAGE_SIZE + 1
  const last = Math.min(page * PAGE_SIZE, total)
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <p role="status" className="text-ink-muted">
        {first} a {last} de {total} {noun}
      </p>
      <div className="flex gap-3">
        <Button variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Anterior
        </Button>
        <Button variant="secondary" disabled={last >= total} onClick={() => onChange(page + 1)}>
          Próxima
        </Button>
      </div>
    </div>
  )
}
