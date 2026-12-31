import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { api, unwrap, type Schemas } from '@/lib/api/client'

import type { Priority, ProjectStatus } from './labels'

export type Project = Schemas['ProjectOutput']
export type ProjectSummary = Schemas['ProjectSummaryOutput']
export type ProjectInput = Schemas['ProjectInput']
export type ProjectAction = Schemas['ProjectAction']
export type Colleague = Schemas['ColleagueOutput']
export type Activity = Schemas['ActivityOutput']

export type ProjectFilters = {
  search?: string
  status?: ProjectStatus
  priority?: Priority
  category?: number
  late?: boolean
  mine?: boolean
  page?: number
}

export const PAGE_SIZE = 25

const PROJECTS = ['projects']
const detailKey = (id: number) => [...PROJECTS, 'detail', id]
const byId = (project_id: number) => ({ params: { path: { project_id } } })

export function useProjects(query: ProjectFilters) {
  return useQuery({
    queryKey: [...PROJECTS, 'list', query],
    queryFn: () => unwrap(api.GET('/api/v1/projects', { params: { query } })),
    // Mantém a lista na tela enquanto a próxima página ou o novo filtro carrega.
    placeholderData: keepPreviousData,
  })
}

export function useProject(id: number) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: () => unwrap(api.GET('/api/v1/projects/{project_id}', byId(id))),
  })
}

type ActivityPage = Schemas['PaginatedActivityOutputList']

function useActivity(queryKey: unknown[], getPage: (page: number) => Promise<ActivityPage>) {
  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => getPage(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
  })
}
export type ActivityQuery = ReturnType<typeof useActivity>

export const useProjectActivity = (project_id: number) =>
  useActivity([...PROJECTS, 'activity', project_id], (page) =>
    unwrap(
      api.GET('/api/v1/projects/{project_id}/activity', {
        params: { path: { project_id }, query: { page } },
      }),
    ),
  )

export const useTaskActivity = (task_id: number) =>
  useActivity(['tasks', 'activity', task_id], (page) =>
    unwrap(
      api.GET('/api/v1/tasks/{task_id}/activity', {
        params: { path: { task_id }, query: { page } },
      }),
    ),
  )

/** Quem pode liderar ou colaborar, com a carga atual para quem pode vê-la. */
export function usePeople() {
  return useQuery({ queryKey: ['people'], queryFn: () => unwrap(api.GET('/api/v1/people')) })
}

/** Toda alteração devolve o projeto completo, que passa direto para a tela. */
function useProjectMutation<Input>(mutationFn: (input: Input) => Promise<Project>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (project) => client.setQueryData(detailKey(project.id), project),
    // Também em caso de erro: um conflito indica que o projeto na tela ficou antigo.
    // Pessoas e equipe mostram quantos projetos cada um lidera, e quem sai deixa tarefas livres.
    onSettled: () =>
      Promise.all(
        [PROJECTS, ['tasks'], ['people'], ['users']].map((queryKey) =>
          client.invalidateQueries({ queryKey }),
        ),
      ),
  })
}

export const useCreateProject = () =>
  useProjectMutation((body: ProjectInput) => unwrap(api.POST('/api/v1/projects', { body })))

export const useUpdateProject = (id: number) =>
  useProjectMutation((body: Schemas['ProjectUpdateInput']) =>
    unwrap(api.PUT('/api/v1/projects/{project_id}', { ...byId(id), body })),
  )

export type Transition = Exclude<ProjectAction, 'edit' | 'manage_members' | 'delete'>
export type TransitionValues = { reason: string; leader_id: number }

const TRANSITIONS: Record<Transition, (id: number, body: TransitionValues) => Promise<Project>> = {
  publish: (id) => unwrap(api.POST('/api/v1/projects/{project_id}/publish', byId(id))),
  withdraw: (id) => unwrap(api.POST('/api/v1/projects/{project_id}/withdraw', byId(id))),
  start: (id, { leader_id }) =>
    unwrap(api.POST('/api/v1/projects/{project_id}/start', { ...byId(id), body: { leader_id } })),
  claim: (id) => unwrap(api.POST('/api/v1/projects/{project_id}/claim', byId(id))),
  assign_leader: (id, { leader_id }) =>
    unwrap(
      api.POST('/api/v1/projects/{project_id}/assign-leader', { ...byId(id), body: { leader_id } }),
    ),
  release: (id, { reason }) =>
    unwrap(api.POST('/api/v1/projects/{project_id}/release', { ...byId(id), body: { reason } })),
  hold: (id, { reason }) =>
    unwrap(api.POST('/api/v1/projects/{project_id}/hold', { ...byId(id), body: { reason } })),
  block: (id, { reason }) =>
    unwrap(api.POST('/api/v1/projects/{project_id}/block', { ...byId(id), body: { reason } })),
  resume: (id) => unwrap(api.POST('/api/v1/projects/{project_id}/resume', byId(id))),
  complete: (id) => unwrap(api.POST('/api/v1/projects/{project_id}/complete', byId(id))),
  reopen: (id, body) =>
    unwrap(api.POST('/api/v1/projects/{project_id}/reopen', { ...byId(id), body })),
  cancel: (id, { reason }) =>
    unwrap(api.POST('/api/v1/projects/{project_id}/cancel', { ...byId(id), body: { reason } })),
  reactivate: (id, { reason }) =>
    unwrap(api.POST('/api/v1/projects/{project_id}/reactivate', { ...byId(id), body: { reason } })),
}

export const useTransition = (id: number) =>
  useProjectMutation(({ action, ...values }: TransitionValues & { action: Transition }) =>
    TRANSITIONS[action](id, values),
  )

export function useDeleteProject(id: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => unwrap(api.DELETE('/api/v1/projects/{project_id}', byId(id))),
    onSuccess: () => client.invalidateQueries({ queryKey: [...PROJECTS, 'list'] }),
  })
}

export const useAddMember = (id: number) =>
  useProjectMutation((user_id: number) =>
    unwrap(api.POST('/api/v1/projects/{project_id}/members', { ...byId(id), body: { user_id } })),
  )

export const useRemoveMember = (project_id: number) =>
  useProjectMutation((user_id: number) =>
    unwrap(
      api.DELETE('/api/v1/projects/{project_id}/members/{user_id}', {
        params: { path: { project_id, user_id } },
      }),
    ),
  )

export const useAddLink = (id: number) =>
  useProjectMutation((body: Schemas['ProjectLinkInput']) =>
    unwrap(api.POST('/api/v1/projects/{project_id}/links', { ...byId(id), body })),
  )

export const useRemoveLink = (project_id: number) =>
  useProjectMutation((link_id: number) =>
    unwrap(
      api.DELETE('/api/v1/projects/{project_id}/links/{link_id}', {
        params: { path: { project_id, link_id } },
      }),
    ),
  )
