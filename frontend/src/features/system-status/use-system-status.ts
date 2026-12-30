import { useQuery } from '@tanstack/react-query'

import { api } from '@/lib/api/client'

export type SystemStatus = 'ok' | 'database-unavailable'

async function fetchSystemStatus(): Promise<SystemStatus> {
  const { data, error, response } = await api.GET('/api/v1/health')
  if (data?.database === 'ok') return 'ok'
  if (typeof error === 'object' && error.database === 'unavailable') return 'database-unavailable'
  throw new Error(`Resposta inesperada do servidor: ${response.status}`)
}

export function useSystemStatus() {
  return useQuery({ queryKey: ['system-status'], queryFn: fetchSystemStatus, retry: false })
}
