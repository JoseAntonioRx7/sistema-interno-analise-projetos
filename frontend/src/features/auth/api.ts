import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'

import { api, unwrap, type Schemas } from '@/lib/api/client'

export type Me = Schemas['MeOutput']
export type Permission = Schemas['PermissionsEnum']

const ME = ['me']

/** `null` significa que ninguém está conectado. */
async function fetchMe(): Promise<Me | null> {
  const call = api.GET('/api/v1/auth/me')
  const response = await call.then(
    (result) => result.response,
    () => null,
  )
  return response?.status === 401 ? null : unwrap(call)
}

export function useMe() {
  // Vários componentes perguntam ao abrir a página; um minuto evita repetir a consulta.
  return useQuery({ queryKey: ME, queryFn: fetchMe, staleTime: 60_000 })
}

/** Troca a pessoa conectada e descarta tudo o que a anterior tinha carregado. */
export function setCurrentUser(client: QueryClient, me: Me | null) {
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== ME[0] })
  client.setQueryData(ME, me)
}

export function useLogin() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: Schemas['LoginInput']) => unwrap(api.POST('/api/v1/auth/login', { body })),
    onSuccess: (me) => setCurrentUser(client, me),
  })
}

export function useLogout() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/auth/logout')),
    onSuccess: () => setCurrentUser(client, null),
  })
}

export function useLinkOwner(key: string) {
  return useQuery({
    queryKey: ['link', key],
    queryFn: () => unwrap(api.POST('/api/v1/auth/check-link', { body: { key } })),
    // O link só muda quando é usado; conferir de novo depois disso mostraria um erro falso.
    staleTime: Infinity,
    retry: false,
  })
}

export function useSetPassword() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: Schemas['SetPasswordInput']) =>
      unwrap(api.POST('/api/v1/auth/set-password', { body })),
    onSuccess: (me) => setCurrentUser(client, me),
  })
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (body: Schemas['ChangePasswordInput']) =>
      unwrap(api.POST('/api/v1/auth/change-password', { body })),
  })
}
