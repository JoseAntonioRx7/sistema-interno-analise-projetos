import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { dayFromToday } from '@/lib/format'
import { admin, apiError, member, renderApp, emptyDashboard } from '@/test-utils'

import type { MyTask, ProjectTasks, Task, TaskSummary } from './api'

const rui = { id: 4, full_name: 'Rui Demo' }
const lia = { id: 2, full_name: 'Lia Demo' }

const summary = (id: number, values: Partial<TaskSummary> = {}): TaskSummary => ({
  id,
  title: `Tarefa ${id}`,
  status: 'todo',
  priority: 'medium',
  assignee: null,
  due_date: null,
  days_late: 0,
  completed_at: null,
  comment_count: 0,
  allowed_actions: ['edit', 'move', 'assign', 'delete', 'comment'],
  ...values,
})
const task: Task = {
  ...summary(1),
  title: 'Revisar contrato',
  project: { id: 7, name: 'Portal do cliente', planned_end: '2030-01-31' },
  description: 'Ler as cláusulas.',
  start_date: null,
  created_by: lia,
  created_at: '2026-12-01T12:00:00Z',
  version: 3,
  assignees: [lia, rui],
  comments: [],
}
const project = {
  id: 7,
  name: 'Portal do cliente',
  objective: '',
  status: 'in_progress',
  priority: 'high',
  leader: lia,
  planned_end: '2030-01-31',
  days_late: 0,
  progress: { done: 1, total: 2, percent: 50, elapsed_percent: 10 },
  members: [],
  links: [],
  allowed_actions: [],
}
const board = (tasks: TaskSummary[], values: Partial<ProjectTasks> = {}) =>
  Response.json({ can_create: true, assignees: [lia, rui], tasks, ...values })

const open = (path: string, handlers = {}, me = admin) =>
  renderApp(path, {
    'GET /auth/me': () => Response.json(me),
    'GET /projects/7': () => Response.json(project),
    'GET /projects/7/tasks': () => board([summary(1, { title: task.title })]),
    'GET /tasks/1': () => Response.json(task),
    ...handlers,
  })

const column = (name: string) => within(screen.getByRole('region', { name }))

describe('tarefas do projeto', () => {
  it('sem tarefas, diz isso e oferece a primeira só a quem pode criar', async () => {
    open('/projetos/7/tarefas', { 'GET /projects/7/tasks': () => board([]) })
    expect(await screen.findByText('Sem tarefas')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nova tarefa' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'A fazer' })).not.toBeInTheDocument()
  })

  it('move pelo teclado na hora, avisa e mantém o foco no cartão', async () => {
    let status = 'todo'
    let release = () => {}
    open('/projetos/7/tarefas', {
      'GET /projects/7/tasks': () =>
        board([summary(1, { title: task.title, status: status as TaskSummary['status'] })]),
      'POST /tasks/1/move': async (request: Request) => {
        await new Promise<void>((resolve) => (release = resolve))
        status = ((await request.json()) as { status: string }).status
        return Response.json({ ...task, status })
      },
    })
    const name = 'Mover “Revisar contrato” para'
    ;(await screen.findByRole('button', { name })).focus()
    await userEvent.keyboard('{Enter}')
    await screen.findByRole('menu')
    await userEvent.keyboard('{ArrowDown}{Enter}')
    // O servidor ainda não respondeu.
    const moved = await waitFor(() => column('Em revisão').getByRole('button', { name }))
    await waitFor(() => expect(moved).toHaveFocus())
    release()
    expect(await screen.findByText('“Revisar contrato” movida para Em revisão.')).toBeVisible()
    expect(column('A fazer').queryByRole('button', { name })).not.toBeInTheDocument()
  })

  it('devolve o cartão à coluna de antes quando o servidor recusa', async () => {
    open('/projetos/7/tarefas', {
      'POST /tasks/1/move': () => apiError(409, 'project_closed', 'O projeto foi encerrado.'),
    })
    await userEvent.click(await screen.findByRole('button', { name: /^Mover/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Concluída' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('O projeto foi encerrado.')
    expect(column('A fazer').getByText('Revisar contrato')).toBeInTheDocument()
  })

  it('mostra as três concluídas mais recentes e o total da coluna', async () => {
    const done = [1, 2, 3, 4, 5].map((n) =>
      summary(n, { status: 'done', completed_at: `2026-12-0${n}T12:00:00Z` }),
    )
    open('/projetos/7/tarefas', { 'GET /projects/7/tasks': () => board(done) })
    const list = within(await screen.findByRole('region', { name: 'Concluída' }))
    expect(list.getByRole('heading')).toHaveTextContent('Concluída5')
    const titles = () => list.getAllByText(/^Tarefa/).map((item) => item.textContent)
    expect(titles()).toEqual(['Tarefa 5', 'Tarefa 4', 'Tarefa 3'])
    await userEvent.click(list.getByRole('button', { name: 'Mostrar mais 2' }))
    expect(titles()).toHaveLength(5)
  })

  it('filtra por responsável no endereço e, sem permissão, não oferece ações', async () => {
    const tasks = [
      summary(1, { assignee: rui, allowed_actions: [] }),
      summary(2, { allowed_actions: [] }),
    ]
    const { router } = open('/projetos/7/tarefas?ver=lista', {
      'GET /projects/7/tasks': () => board(tasks, { can_create: false }),
    })
    await userEvent.selectOptions(await screen.findByLabelText('Responsável'), 'Sem responsável')
    expect(screen.queryByText('Tarefa 1')).not.toBeInTheDocument()
    expect(screen.getByText('Tarefa 2')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?ver=lista&responsavel=ninguem')
    expect(screen.queryByRole('button', { name: /^Mover|Nova tarefa/ })).not.toBeInTheDocument()
  })

  it('cria com o que foi preenchido e avisa do prazo depois do projeto sem impedir', async () => {
    let sent: unknown
    open('/projetos/7/tarefas', {
      'POST /projects/7/tasks': async (request: Request) => {
        sent = await request.json()
        return Response.json(task, { status: 201 })
      },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Nova tarefa' }))
    const panel = within(screen.getByRole('dialog', { name: 'Nova tarefa' }))
    await userEvent.click(panel.getByRole('button', { name: 'Criar tarefa' }))
    expect(await panel.findByText('Informe o título.')).toBeInTheDocument()
    await userEvent.type(panel.getByLabelText('Título'), 'Revisar contrato')
    await userEvent.selectOptions(panel.getByLabelText('Responsável'), 'Rui Demo')
    await userEvent.type(panel.getByLabelText('Prazo'), '2030-02-10')
    expect(panel.getByText(/Depois do prazo do projeto/)).toBeInTheDocument()
    await userEvent.click(panel.getByRole('button', { name: 'Criar tarefa' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(sent).toEqual({
      title: 'Revisar contrato',
      description: '',
      priority: 'medium',
      assignee_id: 4,
      start_date: null,
      due_date: '2030-02-10',
    })
  })
})

describe('painel da tarefa', () => {
  it('edita com a versão lida e mostra o conflito sem perder o texto', async () => {
    let sent: unknown
    open('/projetos/7/tarefas?tarefa=1', {
      'PUT /tasks/1': async (request: Request) => {
        sent = await request.json()
        return apiError(409, 'stale_version', 'Outra pessoa alterou esta tarefa.')
      },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Editar tarefa' }))
    await userEvent.type(screen.getByLabelText('Título'), ' 2')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar tarefa' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Outra pessoa alterou')
    expect(sent).toMatchObject({ title: 'Revisar contrato 2', version: 3, assignee_id: null })
    expect(screen.getByLabelText('Título')).toHaveValue('Revisar contrato 2')
  })

  it('assume, comenta e só permite alterar o próprio comentário', async () => {
    const comment = {
      id: 9,
      author: lia,
      body: 'Falta o anexo.',
      created_at: '2026-12-02T12:00:00Z',
      edited_at: null,
      allowed_actions: [],
    }
    let current: Task = {
      ...task,
      allowed_actions: ['take', 'comment'],
      comments: [comment],
    }
    const { router } = open(
      '/projetos/7/tarefas?tarefa=1',
      {
        'GET /tasks/1': () => Response.json(current),
        'POST /tasks/1/take': () => {
          current = { ...current, assignee: rui, allowed_actions: ['edit', 'move', 'comment'] }
          return Response.json(current)
        },
        'POST /tasks/1/comments': async (request: Request) => {
          const { body } = (await request.json()) as { body: string }
          const mine = { ...comment, id: 10, author: rui, body }
          current = {
            ...current,
            comments: [...current.comments, { ...mine, allowed_actions: ['edit', 'delete'] }],
          }
          return Response.json(current, { status: 201 })
        },
      },
      member,
    )
    const panel = within(await screen.findByRole('dialog', { name: 'Revisar contrato' }))
    expect(panel.queryByLabelText('Status')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog')).toHaveFocus()
    await userEvent.click(panel.getByRole('button', { name: 'Assumir tarefa' }))
    expect(await panel.findByLabelText('Status')).toBeInTheDocument()
    await userEvent.type(panel.getByLabelText('Novo comentário'), 'Anexado.')
    await userEvent.click(panel.getByRole('button', { name: 'Comentar' }))
    expect(await panel.findByText('Anexado.')).toBeInTheDocument()
    expect(panel.getByLabelText('Novo comentário')).toHaveValue('')
    expect(panel.getAllByRole('button', { name: 'Editar comentário' })).toHaveLength(1)
    await userEvent.keyboard('{Escape}')
    expect(router.state.location.search).toBe('')
  })

  it('confirma antes de excluir e explica quando a tarefa não existe mais', async () => {
    let deleted = false
    const { router } = open('/projetos/7/tarefas?tarefa=1', {
      'GET /projects/7/tasks': () => board(deleted ? [] : [summary(1)]),
      'DELETE /tasks/1': () => {
        deleted = true
        return new Response(null, { status: 204 })
      },
      'GET /tasks/2': () => apiError(404, 'not_found', 'Não encontrado.'),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir tarefa' }))
    expect(deleted).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Excluir tarefa' }))
    expect(await screen.findByText('Sem tarefas')).toBeInTheDocument()
    await router.navigate('/projetos/7/tarefas?tarefa=2')
    expect(await screen.findByRole('dialog', { name: 'Tarefa não encontrada' })).toBeVisible()
  })
})

describe('minhas atividades', () => {
  const mine = (id: number, due_date: string | null, days_late = 0): MyTask => ({
    ...summary(id, { due_date, days_late }),
    project: task.project,
  })

  it('agrupa por prazo e não mostra grupos vazios', async () => {
    open('/minhas-atividades', {
      'GET /tasks': () =>
        Response.json([
          mine(1, dayFromToday(-2), 2),
          mine(2, dayFromToday(0)),
          mine(3, dayFromToday(7)),
          mine(4, dayFromToday(8)),
        ]),
    })
    expect(await screen.findByText('4 tarefas abertas em todos os projetos')).toBeInTheDocument()
    const groups = screen.getAllByRole('heading', { level: 2 })
    expect(groups.map((group) => group.textContent)).toEqual([
      'Atrasadas',
      'Hoje',
      'Próximos 7 dias',
      'Depois',
    ])
    expect(screen.getAllByRole('link', { name: 'Portal do cliente' })[0]).toHaveAttribute(
      'href',
      '/projetos/7/tarefas',
    )
  })

  it('orienta quem não tem tarefas', async () => {
    open('/minhas-atividades', { 'GET /tasks': () => Response.json([]) }, member)
    expect(await screen.findByText('Nenhuma tarefa aberta com você.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Minhas atividades' })).toBeInTheDocument()
  })

  it('não abre para o Visualizador', async () => {
    const { router } = open(
      '/minhas-atividades',
      {
        'GET /dashboard': () => Response.json(emptyDashboard),
        'GET /people': () => Response.json([]),
      },
      { ...member, role: 'viewer', permissions: [] },
    )
    expect(await screen.findByText('Ainda não há o que acompanhar.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(screen.queryByRole('link', { name: 'Minhas atividades' })).not.toBeInTheDocument()
  })
})
