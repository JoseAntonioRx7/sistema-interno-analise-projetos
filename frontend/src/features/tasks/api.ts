import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query'

import { useActivity } from '@/features/activity/api'
import type { CommentEdit } from '@/features/comments/Comments'
import { api, unwrap, type Schemas } from '@/lib/api/client'

import type { TaskStatus } from './labels'

export type Task = Schemas['TaskOutput']
export type TaskSummary = Schemas['TaskSummaryOutput']
export type MyTask = Schemas['MyTaskOutput']
export type ProjectTasks = Schemas['ProjectTasksOutput']
export type TaskInput = Schemas['TaskInput']

const TASKS = ['tasks']
const boardKey = (projectId: number) => [...TASKS, 'project', projectId]
const mineKey = [...TASKS, 'mine']
const detailKey = (id: number) => [...TASKS, 'detail', id]
const byId = (task_id: number) => ({ params: { path: { task_id } } })

// Sem WebSocket: recarrega neste intervalo e ao voltar para a janela.
const REFRESH = { refetchInterval: 30_000 }

export function useProjectTasks(project_id: number) {
  return useQuery({
    queryKey: boardKey(project_id),
    queryFn: () =>
      unwrap(api.GET('/api/v1/projects/{project_id}/tasks', { params: { path: { project_id } } })),
    ...REFRESH,
  })
}

export function useMyTasks() {
  return useQuery({
    queryKey: mineKey,
    queryFn: () => unwrap(api.GET('/api/v1/tasks')),
    ...REFRESH,
  })
}

export function useTask(id: number) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: () => unwrap(api.GET('/api/v1/tasks/{task_id}', byId(id))),
    ...REFRESH,
  })
}

export const useTaskActivity = (task_id: number) =>
  useActivity([...TASKS, 'activity', task_id], (page) =>
    unwrap(
      api.GET('/api/v1/tasks/{task_id}/activity', {
        params: { path: { task_id }, query: { page } },
      }),
    ),
  )

/** O progresso aparece nos projetos, então eles também ficam antigos. */
function refresh(client: QueryClient) {
  // Com outra alteração em curso, a resposta agora desfaria na tela o que ela já mostrou.
  if (client.isMutating({ mutationKey: TASKS }) > 1) return
  return Promise.all(
    [TASKS, ['projects']].map((queryKey) => client.invalidateQueries({ queryKey })),
  )
}

/** Toda alteração devolve a tarefa completa, que passa direto para a tela. */
function useTaskMutation<Input>(mutationFn: (input: Input) => Promise<Task>) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: TASKS,
    mutationFn,
    onSuccess: (task) => client.setQueryData(detailKey(task.id), task),
    // Também em caso de erro: um conflito indica que a tarefa na tela ficou antiga.
    onSettled: () => refresh(client),
  })
}

export const useCreateTask = (project_id: number) =>
  useTaskMutation((body: TaskInput) =>
    unwrap(
      api.POST('/api/v1/projects/{project_id}/tasks', { params: { path: { project_id } }, body }),
    ),
  )

export const useUpdateTask = (id: number) =>
  useTaskMutation((body: Schemas['TaskUpdateInput']) =>
    unwrap(api.PUT('/api/v1/tasks/{task_id}', { ...byId(id), body })),
  )

export const useTakeTask = (id: number) =>
  useTaskMutation(() => unwrap(api.POST('/api/v1/tasks/{task_id}/take', byId(id))))

export function useTaskComments(task_id: number) {
  const byComment = (comment_id: number) => ({ params: { path: { task_id, comment_id } } })
  const path = '/api/v1/tasks/{task_id}/comments/{comment_id}'
  const add = useTaskMutation((body: string) =>
    unwrap(api.POST('/api/v1/tasks/{task_id}/comments', { ...byId(task_id), body: { body } })),
  )
  const edit = useTaskMutation(({ id, body }: CommentEdit) =>
    unwrap(api.PUT(path, { ...byComment(id), body: { body } })),
  )
  const remove = useTaskMutation((id: number) => unwrap(api.DELETE(path, byComment(id))))
  return { add: add.mutateAsync, edit: edit.mutateAsync, remove: remove.mutateAsync }
}

export function useDeleteTask(id: number) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: TASKS,
    mutationFn: () => unwrap(api.DELETE('/api/v1/tasks/{task_id}', byId(id))),
    onSuccess: () => {
      client.removeQueries({ queryKey: detailKey(id) })
      return refresh(client)
    },
  })
}

type Move = { id: number; status: TaskStatus }

/** Aplica o novo status em qualquer lugar da memória em que a tarefa apareça. */
function showMoved(data: unknown, { id, status }: Move): unknown {
  const move = <T extends TaskSummary>(task: T): T =>
    task.id === id
      ? { ...task, status, completed_at: status === 'done' ? new Date().toISOString() : null }
      : task
  if (Array.isArray(data)) return (data as MyTask[]).map(move)
  if (typeof data !== 'object' || data === null) return data
  if ('tasks' in data) {
    const board = data as ProjectTasks
    return { ...board, tasks: board.tasks.map(move) }
  }
  return 'status' in data ? move(data as Task) : data
}

/** O cartão muda de coluna na hora. Se o servidor recusar, volta para onde estava. */
export function useMoveTask() {
  const client = useQueryClient()
  return useMutation({
    mutationKey: TASKS,
    mutationFn: ({ id, status }: Move) =>
      unwrap(api.POST('/api/v1/tasks/{task_id}/move', { ...byId(id), body: { status } })),
    onMutate: async (move) => {
      await client.cancelQueries({ queryKey: TASKS })
      const before: [QueryKey, unknown][] = client.getQueriesData({ queryKey: TASKS })
      for (const [key, data] of before) client.setQueryData(key, showMoved(data, move))
      return before
    },
    onError: (_error, _move, before) => {
      for (const [key, data] of before ?? []) client.setQueryData(key, data)
    },
    onSettled: () => refresh(client),
  })
}
