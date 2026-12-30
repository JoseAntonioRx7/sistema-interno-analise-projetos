import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { setCurrentUser } from '@/features/auth/api'
import { ApiError } from '@/lib/api/client'

export function createQueryClient(): QueryClient {
  // Sessão encerrada em qualquer chamada: volta para a entrada, sem dados antigos na tela.
  const onError = (error: Error) => {
    if (error instanceof ApiError && error.status === 401) setCurrentUser(client, null)
  }
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        // Repetir só ajuda quando a falha pode ser passageira.
        retry: (count, error) =>
          count < 2 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
      },
    },
  })
  return client
}
