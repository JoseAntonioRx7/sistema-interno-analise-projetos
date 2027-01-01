import { FilterSelect } from '@/components/ui/FilterSelect'

import { usePeople } from './api'
import { PRIORITIES, STATUSES, type Priority, type ProjectStatus } from './labels'

type FilterProps<T> = {
  value: T | undefined
  className?: string
  onChange: (value: string) => void
}

export function LeaderFilter(props: FilterProps<number>) {
  const people = usePeople()
  const options = people.data?.map(({ id, full_name }): [number, string] => [id, full_name])
  return <FilterSelect label="Líder" options={options ?? []} {...props} />
}

const statuses = Object.entries(STATUSES).map(([id, { label }]): [string, string] => [id, label])
export const StatusFilter = (props: FilterProps<ProjectStatus>) => (
  <FilterSelect label="Status" options={statuses} {...props} />
)

export const PriorityFilter = (props: FilterProps<Priority>) => (
  <FilterSelect label="Prioridade" options={Object.entries(PRIORITIES)} {...props} />
)
