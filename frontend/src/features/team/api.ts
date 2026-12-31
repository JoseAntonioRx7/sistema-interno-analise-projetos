import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, unwrap, type Schemas } from '@/lib/api/client'

export type User = Schemas['UserOutput']
export type UserInput = Schemas['UserInput']
export type AccessLink = Schemas['AccessLinkOutput']

const USERS = ['users']

export function useUsers() {
  return useQuery({ queryKey: USERS, queryFn: () => unwrap(api.GET('/api/v1/users')) })
}

function useUserMutation<Input, Output>(mutationFn: (input: Input) => Promise<Output>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    // Também em caso de erro: um conflito indica que a lista na tela ficou antiga.
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: USERS }),
        client.invalidateQueries({ queryKey: ['me'] }),
        client.invalidateQueries({ queryKey: ['people'] }),
        client.invalidateQueries({ queryKey: ['projects'] }), // mostram o nome do líder
        client.invalidateQueries({ queryKey: ['tasks'] }),
      ]),
  })
}

const byId = (id: number) => ({ params: { path: { user_id: id } } })

export const useInviteUser = () =>
  useUserMutation((body: UserInput) => unwrap(api.POST('/api/v1/users', { body })))

export const useUpdateUser = (id: number) =>
  useUserMutation((body: UserInput) =>
    unwrap(api.PUT('/api/v1/users/{user_id}', { ...byId(id), body })),
  )

export const useCreateAccessLink = () =>
  useUserMutation((id: number) => unwrap(api.POST('/api/v1/users/{user_id}/access-link', byId(id))))

/** O que fica para trás ao desativar a conta: projetos que precisam de destino e tarefas. */
export function useOpenWork(id: number) {
  return useQuery({
    queryKey: ['open-work', id],
    queryFn: () => unwrap(api.GET('/api/v1/users/{user_id}/open-work', byId(id))),
    gcTime: 0, // cada abertura do diálogo parte da lista atual
  })
}

export const useDeactivateUser = (id: number) =>
  useUserMutation((handovers: Schemas['HandoverInput'][]) =>
    unwrap(api.POST('/api/v1/users/{user_id}/deactivate', { ...byId(id), body: { handovers } })),
  )

export const useReactivateUser = () =>
  useUserMutation((id: number) => unwrap(api.POST('/api/v1/users/{user_id}/reactivate', byId(id))))
