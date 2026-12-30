import { Badge } from '@/components/ui/Badge'

import { STATUSES, type ProjectStatus } from './labels'

export function StatusBadge({ status }: { status: ProjectStatus }) {
  const { label, tone } = STATUSES[status]
  return <Badge tone={tone}>{label}</Badge>
}
