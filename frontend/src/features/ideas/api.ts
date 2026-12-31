import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useActivity } from '@/features/activity/api'
import type { CommentEdit } from '@/features/comments/Comments'
import { api, unwrap, type Schemas } from '@/lib/api/client'

import type { IdeaStatus, Potential } from './labels'

export type Idea = Schemas['IdeaOutput']
export type IdeaSummary = Schemas['IdeaSummaryOutput']
export type IdeaInput = Schemas['IdeaInput']
export type IdeaFilters = { search?: string; status?: IdeaStatus; page?: number }

const IDEAS = ['ideas']
const detailKey = (id: number) => [...IDEAS, 'detail', id]
const byId = (idea_id: number) => ({ params: { path: { idea_id } } })

export function useIdeas(query: IdeaFilters) {
  return useQuery({
    queryKey: [...IDEAS, 'list', query],
    queryFn: () => unwrap(api.GET('/api/v1/ideas', { params: { query } })),
    // Mantém a lista na tela enquanto a próxima página ou o novo filtro carrega.
    placeholderData: keepPreviousData,
  })
}

export function useIdea(id: number) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: () => unwrap(api.GET('/api/v1/ideas/{idea_id}', byId(id))),
  })
}

export const useIdeaActivity = (idea_id: number) =>
  useActivity([...IDEAS, 'activity', idea_id], (page) =>
    unwrap(
      api.GET('/api/v1/ideas/{idea_id}/activity', {
        params: { path: { idea_id }, query: { page } },
      }),
    ),
  )

/** Toda alteração devolve a ideia completa, que passa direto para a tela. */
function useIdeaMutation<Input = void>(mutationFn: (input: Input) => Promise<Idea>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (idea) => client.setQueryData(detailKey(idea.id), idea),
    // Também em caso de erro: um conflito indica que a ideia na tela ficou antiga.
    onSettled: () => client.invalidateQueries({ queryKey: IDEAS }),
  })
}

export const useCreateIdea = () =>
  useIdeaMutation((body: IdeaInput) => unwrap(api.POST('/api/v1/ideas', { body })))

export const useUpdateIdea = (id: number) =>
  useIdeaMutation((body: Schemas['IdeaUpdateInput']) =>
    unwrap(api.PUT('/api/v1/ideas/{idea_id}', { ...byId(id), body })),
  )

export const useEvaluateIdea = (id: number) =>
  useIdeaMutation(() => unwrap(api.POST('/api/v1/ideas/{idea_id}/evaluate', byId(id))))

export const useApproveIdea = (id: number) =>
  useIdeaMutation((potential: Potential) =>
    unwrap(api.POST('/api/v1/ideas/{idea_id}/approve', { ...byId(id), body: { potential } })),
  )

export const useRejectIdea = (id: number) =>
  useIdeaMutation((reason: string) =>
    unwrap(api.POST('/api/v1/ideas/{idea_id}/reject', { ...byId(id), body: { reason } })),
  )

export function useConvertIdea(id: number) {
  const client = useQueryClient()
  return useIdeaMutation(async (body: Schemas['ConvertInput']) => {
    const idea = await unwrap(api.POST('/api/v1/ideas/{idea_id}/convert', { ...byId(id), body }))
    void client.invalidateQueries({ queryKey: ['projects'] })
    return idea
  })
}

export function useDeleteIdea(id: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => unwrap(api.DELETE('/api/v1/ideas/{idea_id}', byId(id))),
    onSuccess: () => {
      client.removeQueries({ queryKey: detailKey(id) })
      return client.invalidateQueries({ queryKey: IDEAS })
    },
  })
}

export function useIdeaComments(idea_id: number) {
  const byComment = (comment_id: number) => ({ params: { path: { idea_id, comment_id } } })
  const path = '/api/v1/ideas/{idea_id}/comments/{comment_id}'
  const add = useIdeaMutation((body: string) =>
    unwrap(api.POST('/api/v1/ideas/{idea_id}/comments', { ...byId(idea_id), body: { body } })),
  )
  const edit = useIdeaMutation(({ id, body }: CommentEdit) =>
    unwrap(api.PUT(path, { ...byComment(id), body: { body } })),
  )
  const remove = useIdeaMutation((id: number) => unwrap(api.DELETE(path, byComment(id))))
  return { add: add.mutateAsync, edit: edit.mutateAsync, remove: remove.mutateAsync }
}
