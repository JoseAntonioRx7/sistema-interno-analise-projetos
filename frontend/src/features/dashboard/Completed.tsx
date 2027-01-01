import { Select } from '@/components/ui/Field'

import type { Dashboard } from './api'

export const PERIODS = [7, 30, 90]

type CompletedProps = {
  completed: Dashboard['completed']
  days: number
  onChangeDays: (value: string) => void
}

export function Completed({ completed, days, onChangeDays }: CompletedProps) {
  const { projects, tasks, on_time, with_deadline } = completed
  const rows = [
    ['Projetos', projects],
    ['Tarefas', tasks],
    // A contagem, e não só a proporção: "1 de 1" e "40 de 40" não dizem a mesma coisa.
    [
      'Projetos no prazo original',
      with_deadline ? `${on_time} de ${with_deadline}` : 'Sem dados no período',
    ],
  ]
  return (
    <section aria-label="Concluído">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="font-semibold">Concluído</h2>
        <Select
          aria-label="Período do que foi concluído"
          value={days}
          onChange={(event) => onChangeDays(event.target.value)}
        >
          {PERIODS.map((period) => (
            <option key={period} value={period}>
              Últimos {period} dias
            </option>
          ))}
        </Select>
      </div>
      <dl className="mt-3 space-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-ink-muted">{label}</dt>
            <dd className="text-right font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
