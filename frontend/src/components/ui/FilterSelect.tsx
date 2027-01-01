import { Select } from './Field'

type FilterSelectProps = {
  label: string
  value: string | number | undefined
  /** Valor e texto de cada opção. */
  options: [string | number, string][]
  /** Texto da opção que não filtra. Por padrão, o próprio nome do filtro. */
  all?: string
  className?: string
  onChange: (value: string) => void
}

/** Filtro de lista. Sem rótulo visível: a opção vazia diz o que ele filtra. */
export function FilterSelect({
  label,
  value,
  options,
  all = label,
  className,
  onChange,
}: FilterSelectProps) {
  return (
    <Select
      className={className}
      aria-label={label}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{all}</option>
      {options.map(([option, text]) => (
        <option key={option} value={option}>
          {text}
        </option>
      ))}
    </Select>
  )
}
