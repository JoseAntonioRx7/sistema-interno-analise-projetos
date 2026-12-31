import { useEffect, useRef, useState } from 'react'

import { CONTROL } from './Field'

type SearchBoxProps = {
  label: string
  value: string
  className?: string
  onChange: (value: string) => void
}

/** Busca que se aplica sozinha quando a pessoa para de digitar. */
export function SearchBox({ label, value, className = '', onChange }: SearchBoxProps) {
  const [text, setText] = useState(value)
  const [applied, setApplied] = useState(value)
  // O endereço mudou: por esta busca ou por fora dela (limpar filtros, voltar, menu).
  if (value !== applied) {
    setApplied(value)
    if (value !== text.trim()) setText(value)
  }

  const timer = useRef<number>(undefined)
  // Ao fim da espera, aplica sobre os filtros atuais, não sobre os de quando começou a digitar.
  const latest = useRef(onChange)
  useEffect(() => {
    latest.current = onChange
  })
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <input
      type="search"
      aria-label={label}
      placeholder={label}
      maxLength={150}
      value={text}
      onChange={(event) => {
        const next = event.target.value
        setText(next)
        // Espera a pessoa parar de digitar, em vez de consultar a cada letra.
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => latest.current(next.trim()), 300)
      }}
      className={`${CONTROL} placeholder:text-ink-muted ${className}`}
    />
  )
}
