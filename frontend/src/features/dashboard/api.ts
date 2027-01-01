import { keepPreviousData, useQuery } from '@tanstack/react-query'

import type { Priority, ProjectStatus } from '@/features/projects/labels'
import { api, unwrap, type Schemas } from '@/lib/api/client'

export type Dashboard = Schemas['DashboardOutput']
export type AttentionItem = Schemas['AttentionOutput']
export type AttentionReason = Schemas['AttentionReason']
export type Deadline = Schemas['UpcomingOutput']
export type RecentEntry = Schemas['RecentActivityOutput']

export type DashboardFilters = {
  leader?: number
  status?: ProjectStatus
  priority?: Priority
  days: number
}

export function useDashboard(query: DashboardFilters) {
  return useQuery({
    queryKey: ['dashboard', query],
    queryFn: () => unwrap(api.GET('/api/v1/dashboard', { params: { query } })),
    placeholderData: keepPreviousData,
    // Além disso, recarrega ao abrir a página e ao voltar para a janela.
    refetchInterval: 60_000,
  })
}
