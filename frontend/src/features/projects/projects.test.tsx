import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { Activity } from '@/features/activity/api'
import { describe as phrase, details } from '@/features/activity/history'
import { admin, apiError, member, renderApp, emptyDashboard } from '@/test-utils'

import type { Project, ProjectSummary } from './api'

const summary: ProjectSummary = {
  id: 7,
  name: 'Portal do cliente',
  objective: 'Atender melhor.',
  status: 'in_progress',
  priority: 'high',
  category: { id: 3, name: 'Produto', is_active: false },
  leader: { id: 2, full_name: 'Lia Demo' },
  planned_end: '2026-12-23',
  days_late: 7,
  progress: { done: 8, total: 12, percent: 66, elapsed_percent: 100 },
  allowed_actions: [],
}
const project: Project = {
  ...summary,
  problem: '',
  description: '',
  notes: '',
  status_reason: '',
  status_changed_at: '2026-12-01T12:00:00Z',
  planned_start: null,
  baseline_end: '2026-12-11',
  actual_start: '2026-10-19',
  actual_end: null,
  members: [{ id: 4, full_name: 'Rui Demo' }],
  links: [{ id: 9, title: 'Contrato', url: 'https://exemplo.local/contrato' }],
  source_idea: null,
  version: 5,
  allowed_actions: ['edit', 'manage_members', 'hold', 'block', 'complete', 'cancel'],
}

const page = <T,>(results: T[], count = results.length) =>
  Response.json({ count, next: null, previous: null, results })

const open = (path: string, handlers = {}, me = admin) =>
  renderApp(path, {
    'GET /auth/me': () => Response.json(me),
    'GET /dashboard': () => Response.json(emptyDashboard),
    'GET /categories': () => Response.json([{ id: 5, name: 'Dados', is_active: true }]),
    'GET /people': () =>
      Response.json([
        { id: 1, full_name: 'Ana Demo', leading: 0 },
        { id: 2, full_name: 'Lia Demo', leading: 2 },
        { id: 4, full_name: 'Rui Demo', leading: 1 },
      ]),
    'GET /projects': () => page([summary]),
    'GET /projects/7': () => Response.json(project),
    'GET /projects/7/tasks': () => Response.json({ can_create: true, assignees: [], tasks: [] }),
    ...handlers,
  })

describe('lista de projetos', () => {
  it('mostra líder, status, tarefas, prazo e atraso', async () => {
    open('/projetos')
    const row = await screen.findByRole('row', { name: /Portal do cliente/ })
    expect(row).toHaveTextContent('Lia Demo')
    expect(row).toHaveTextContent('Em andamento')
    expect(row).toHaveTextContent('8 de 12 tarefas')
    expect(row).toHaveTextContent('100% do prazo decorrido')
    expect(row).toHaveTextContent('7 dias de atraso')
  })

  it('projeto sem tarefas mostra "Sem tarefas", e não 0%', async () => {
    const progress = { done: 0, total: 0, percent: null, elapsed_percent: 40 }
    open('/projetos', { 'GET /projects': () => page([{ ...summary, progress }]) })
    const row = await screen.findByRole('row', { name: /Portal do cliente/ })
    expect(row).toHaveTextContent('Sem tarefas')
    expect(row).not.toHaveTextContent('%')
  })

  it('leva os filtros ao endereço e ao servidor, sem perder os já escolhidos', async () => {
    const queries: string[] = []
    const { router } = open('/projetos?meus=1&pagina=2', {
      'GET /projects': (request: Request) => {
        queries.push(new URL(request.url).search)
        return page([summary])
      },
    })
    const search = await screen.findByRole('searchbox')
    await userEvent.type(search, 'portal')
    // Antes de a busca ser aplicada: ela não pode desfazer esta escolha.
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'blocked')
    await waitFor(() => expect(queries.at(-1)).toContain('search=portal'))
    expect(queries.at(-1)).toContain('status=blocked')
    expect(queries.at(-1)).toContain('mine=true')
    expect(queries.at(-1)).not.toContain('page')
    expect(router.state.location.search).toBe('?meus=1&status=blocked&busca=portal')
    expect(search).toHaveValue('portal')
  })

  it('separa "sem resultado" de "sem projetos" e limpa os filtros', async () => {
    open('/projetos?busca=zzz', {
      'GET /projects': (request: Request) =>
        page(new URL(request.url).searchParams.has('search') ? [] : [summary]),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Limpar filtros' }))
    expect(await screen.findByText('Portal do cliente')).toBeInTheDocument()
    expect(screen.getByRole('searchbox')).toHaveValue('')
  })

  it('só oferece o cadastro a quem pode criar', async () => {
    const { router } = open('/projetos', { 'GET /projects': () => page([]) }, member)
    expect(await screen.findByText('Nenhum projeto cadastrado.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Novo projeto' })).not.toBeInTheDocument()
    await act(() => router.navigate('/projetos/novo'))
    expect(router.state.location.pathname).toBe('/')
  })

  it('filtra por líder, menos entre os disponíveis, que ainda não têm um', async () => {
    const queries: string[] = []
    const { router } = open('/projetos', {
      'GET /projects': (request: Request) => {
        queries.push(new URL(request.url).search)
        return page([summary])
      },
    })
    await screen.findByRole('option', { name: 'Lia Demo' })
    await userEvent.selectOptions(screen.getByLabelText('Líder'), 'Lia Demo')
    await waitFor(() => expect(queries.at(-1)).toBe('?leader=2'))
    expect(router.state.location.search).toBe('?lider=2')
    await userEvent.click(screen.getByRole('link', { name: 'Disponíveis' }))
    expect(screen.queryByLabelText('Líder')).not.toBeInTheDocument()
  })
})

describe('página do projeto', () => {
  it('oferece só as ações que o servidor permite', async () => {
    open('/projetos/7')
    await userEvent.click(await screen.findByRole('button', { name: 'Mais ações' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Editar dados e prazos',
      'Colocar em espera',
      'Marcar como bloqueado',
      'Concluir projeto',
      'Cancelar projeto',
    ])
  })

  it('sem permissões, é só consulta', async () => {
    open('/projetos/7', {
      'GET /projects/7': () => Response.json({ ...project, allowed_actions: [] }),
    })
    expect(await screen.findByText('Rui Demo')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Contrato/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mais ações|Remover|Adicionar/ })).toBeNull()
  })

  it('exige o motivo antes de chamar o servidor e mostra o resultado', async () => {
    let sent: unknown
    open('/projetos/7', {
      'POST /projects/7/block': async (request: Request) => {
        sent = await request.json()
        return Response.json({ ...project, status: 'blocked', status_reason: 'Sem acesso.' })
      },
      'GET /projects/7': () =>
        Response.json(
          sent ? { ...project, status: 'blocked', status_reason: 'Sem acesso.' } : project,
        ),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Mais ações' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Marcar como bloqueado' }))
    const dialog = within(screen.getByRole('dialog'))
    const confirm = dialog.getByRole('button', { name: 'Marcar como bloqueado' })
    await userEvent.click(confirm)
    expect(await dialog.findByText('Preencha este campo.')).toBeInTheDocument()
    expect(sent).toBeUndefined()
    await userEvent.type(dialog.getByLabelText('O que está impedindo'), 'Sem acesso.')
    await userEvent.click(confirm)
    expect(await screen.findByText('Projeto bloqueado.')).toBeInTheDocument()
    expect(screen.getByText('Sem acesso.')).toBeInTheDocument()
    expect(sent).toEqual({ reason: 'Sem acesso.' })
  })

  it('mostra o conflito quando a situação mudou enquanto a página estava aberta', async () => {
    open('/projetos/7', {
      'GET /projects/7': () => Response.json({ ...project, allowed_actions: ['publish'] }),
      'POST /projects/7/publish': () => apiError(409, 'invalid_transition', 'O status mudou.'),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Publicar projeto' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('O status mudou.')
  })

  it('com tarefa aberta, explica o que falta em vez de tentar concluir', async () => {
    const { router } = open('/projetos/7')
    await userEvent.click(await screen.findByRole('button', { name: 'Mais ações' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Concluir projeto' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Ainda faltam 4 tarefas' }))
    await userEvent.click(dialog.getByRole('button', { name: 'Ver tarefas' }))
    expect(router.state.location.pathname).toBe('/projetos/7/tarefas')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('destaca a conclusão quando não falta nenhuma tarefa', async () => {
    const progress = { done: 12, total: 12, percent: 100, elapsed_percent: 100 }
    open('/projetos/7', { 'GET /projects/7': () => Response.json({ ...project, progress }) })
    expect(await screen.findByRole('button', { name: 'Concluir projeto' })).toBeInTheDocument()
  })

  it('um erro ao montar a tela tem saída em português', async () => {
    const silenced = vi.spyOn(console, 'error').mockImplementation(() => {})
    open('/projetos/7', { 'GET /projects/7': () => Response.json({ ...project, members: null }) })
    expect(await screen.findByRole('button', { name: 'Recarregar a página' })).toBeInTheDocument()
    silenced.mockRestore()
  })

  it('explica quando o projeto não existe', async () => {
    open('/projetos/7', { 'GET /projects/7': () => apiError(404, 'not_found', 'Não encontrado.') })
    expect(
      await screen.findByRole('heading', { name: 'Projeto não encontrado' }),
    ).toBeInTheDocument()
  })
})

describe('assumir', () => {
  const free: ProjectSummary = {
    ...summary,
    status: 'available',
    leader: null,
    allowed_actions: ['claim'],
  }
  const taken = () =>
    apiError(409, 'project_already_claimed', 'Este projeto já foi assumido por Caio Demo.')
  const claim = async () => {
    await userEvent.click(await screen.findByRole('button', { name: /^Assumir projeto Portal/ }))
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Assumir projeto' }),
    )
  }

  it('mostra o objetivo e leva às tarefas do projeto depois de assumir', async () => {
    const { router } = open('/projetos?disponiveis=1', {
      'GET /projects': () => page([free]),
      'POST /projects/7/claim': () => Response.json(project),
    })
    expect(await screen.findByText('Atender melhor.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Status')).not.toBeInTheDocument()
    await claim()
    expect(await screen.findByText(/Você assumiu o projeto/)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/projetos/7/tarefas')
    expect(router.state.location.state).toBeNull() // recarregar não repete o aviso
  })

  it('diz quem chegou antes, mesmo que a lista fique vazia, e fecha com Esc', async () => {
    let list = [free]
    open('/projetos?disponiveis=1', {
      'GET /projects': () => page(list),
      'POST /projects/7/claim': () => {
        list = []
        return taken()
      },
    })
    await claim()
    expect(await screen.findByText('Nenhum projeto disponível no momento.')).toBeInTheDocument()
    const dialog = screen.getByRole('dialog', { name: 'Não foi possível assumir' })
    expect(dialog).toHaveTextContent('já foi assumido por Caio Demo')
    expect(dialog).toHaveTextContent('Não há outros projetos disponíveis')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('aponta os projetos que continuam disponíveis', async () => {
    open('/projetos?disponiveis=1', {
      'GET /projects': () => page([free, { ...free, id: 8, name: 'Catálogo' }]),
      'POST /projects/7/claim': taken,
    })
    await claim()
    const dialog = within(await screen.findByRole('dialog', { name: 'Não foi possível assumir' }))
    expect(await dialog.findByRole('link', { name: 'Catálogo' })).toBeInTheDocument()
    expect(dialog.queryByRole('link', { name: 'Portal do cliente' })).not.toBeInTheDocument()
    expect(dialog.queryByRole('link', { name: /Ver todos/ })).not.toBeInTheDocument()
  })

  it('sugere cinco projetos e leva aos demais', async () => {
    const others = [1, 2, 3, 4, 5, 6].map((n) => ({ ...free, id: 10 + n, name: `Outro ${n}` }))
    open('/projetos?disponiveis=1', {
      'GET /projects': () => page([free, ...others]),
      'POST /projects/7/claim': taken,
    })
    await claim()
    const dialog = within(await screen.findByRole('dialog', { name: 'Não foi possível assumir' }))
    expect(await dialog.findAllByRole('link', { name: /^Outro/ })).toHaveLength(5)
    expect(dialog.getByRole('link', { name: 'Ver todos os disponíveis' })).toBeInTheDocument()
  })

  it('não oferece assumir a quem o servidor não permite', async () => {
    open('/projetos?disponiveis=1', {
      'GET /projects': () => page([{ ...free, allowed_actions: [] }]),
    })
    await screen.findByText('Atender melhor.')
    expect(screen.queryByRole('button', { name: /Assumir/ })).not.toBeInTheDocument()
  })

  it('na troca de líder, mostra a carga de cada pessoa e omite quem já lidera', async () => {
    let sent: unknown
    open('/projetos/7', {
      'GET /projects/7': () => Response.json({ ...project, allowed_actions: ['assign_leader'] }),
      'POST /projects/7/assign-leader': async (request: Request) => {
        sent = await request.json()
        return Response.json(project)
      },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Mais ações' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Trocar líder' }))
    const dialog = within(screen.getByRole('dialog'))
    await dialog.findByRole('option', { name: 'Rui Demo (lidera 1 projeto)' })
    expect(dialog.queryByRole('option', { name: /Lia Demo/ })).not.toBeInTheDocument()
    await userEvent.selectOptions(dialog.getByLabelText('Líder'), '4')
    await userEvent.click(dialog.getByRole('button', { name: 'Trocar líder' }))
    expect(await screen.findByText('Líder trocado.')).toBeInTheDocument()
    expect(sent).toEqual({ leader_id: 4 })
  })
})

describe('edição', () => {
  it('envia a versão lida e mantém a categoria desativada que já estava em uso', async () => {
    let sent: unknown
    open('/projetos/7/editar', {
      'PUT /projects/7': async (request: Request) => {
        sent = await request.json()
        return apiError(409, 'stale_version', 'Outra pessoa alterou este projeto.')
      },
    })
    await screen.findByRole('option', { name: 'Dados' })
    expect(screen.getByLabelText(/Categoria/)).toHaveDisplayValue('Produto')
    await userEvent.type(screen.getByLabelText('Nome'), ' 2')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Outra pessoa alterou')
    expect(sent).toMatchObject({
      name: 'Portal do cliente 2',
      category: 3,
      planned_start: null,
      planned_end: '2026-12-23',
      version: 5,
    })
    expect(screen.getByLabelText('Nome')).toHaveValue('Portal do cliente 2')
  })
})

describe('histórico', () => {
  const entry = (values: Partial<Activity>): Activity => ({
    id: 1,
    action: 'project.updated',
    actor: { id: 1, full_name: 'Ana Demo' },
    target_user: null,
    previous_person: null,
    task: null,
    idea: null,
    changes: {},
    created_at: '2026-12-30T12:00:00Z',
    ...values,
  })

  it('diz de quanto para quanto mudou, sem despejar textos longos', () => {
    const changes = {
      planned_end: [null, '2027-01-31'],
      priority: ['low', 'high'],
      objective: ['antes', 'depois'],
    }
    expect(details(entry({ changes }))).toEqual([
      'Prazo: de vazio para 31 jan. 2027',
      'Prioridade: de Baixa para Alta',
      'Objetivo: texto alterado',
    ])
  })

  it('cita a pessoa envolvida e o motivo', () => {
    const target_user = { id: 2, full_name: 'Lia Demo' }
    expect(phrase(entry({ action: 'project.started', target_user }))).toBe(
      'iniciou o projeto com Lia Demo na liderança',
    )
    const change = { action: 'project.leader_changed', target_user } as const
    expect(phrase(entry({ ...change, previous_person: { id: 3, full_name: 'Rui Demo' } }))).toBe(
      'passou a liderança de Rui Demo para Lia Demo',
    )
    expect(phrase(entry({ action: 'project.released', target_user }))).toBe(
      'devolveu o projeto, que estava com Lia Demo',
    )
    expect(phrase(entry({ action: 'task.unassigned', target_user, changes: { count: 2 } }))).toBe(
      'deixou sem responsável 2 tarefas de Lia Demo',
    )
    const task = { id: 1, title: 'Revisar' }
    const moved = { status: ['todo', 'in_review'] }
    expect(phrase(entry({ action: 'task.moved', task, changes: moved }))).toBe(
      'moveu “Revisar” para Em revisão',
    )
    const assigned = entry({ action: 'task.updated', task, changes: { assignee: [2, null] } })
    expect(details({ ...assigned, previous_person: target_user })).toEqual([
      'Responsável: de Lia Demo para ninguém',
    ])
    const changes = { status: ['in_progress', 'on_hold'], reason: 'Férias.' }
    expect(details(entry({ action: 'project.held', changes }))).toEqual(['Férias.'])
    expect(phrase(entry({ action: 'project.held', changes }))).toBe('colocou o projeto em espera')
  })
})
