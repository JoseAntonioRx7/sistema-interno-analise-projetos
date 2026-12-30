import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { admin, apiError, member, renderApp } from '@/test-utils'

import type { Activity, Project, ProjectSummary } from './api'
import { describe as phrase, details } from './history'

const summary: ProjectSummary = {
  id: 7,
  name: 'Portal do cliente',
  status: 'in_progress',
  priority: 'high',
  category: { id: 3, name: 'Produto', is_active: false },
  leader: { id: 2, full_name: 'Lia Demo' },
  planned_end: '2026-12-23',
  days_late: 7,
}
const project: Project = {
  ...summary,
  objective: 'Atender melhor.',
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
  version: 5,
  allowed_actions: ['edit', 'manage_members', 'hold', 'block', 'complete', 'cancel'],
}

const page = <T,>(results: T[], count = results.length) =>
  Response.json({ count, next: null, previous: null, results })

const open = (path: string, handlers = {}, me = admin) =>
  renderApp(path, {
    'GET /auth/me': () => Response.json(me),
    'GET /categories': () => Response.json([{ id: 5, name: 'Dados', is_active: true }]),
    'GET /people': () => Response.json([{ id: 2, full_name: 'Lia Demo' }]),
    'GET /projects': () => page([summary]),
    'GET /projects/7': () => Response.json(project),
    ...handlers,
  })

describe('lista de projetos', () => {
  it('mostra líder, status, prazo e atraso', async () => {
    open('/projetos')
    const row = await screen.findByRole('row', { name: /Portal do cliente/ })
    expect(row).toHaveTextContent('Lia Demo')
    expect(row).toHaveTextContent('Em andamento')
    expect(row).toHaveTextContent('7 dias de atraso')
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
    const { router } = open('/projetos/novo', { 'GET /projects': () => page([]) }, member)
    expect(await screen.findByText('Nenhum projeto cadastrado.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/projetos')
    expect(screen.queryByRole('button', { name: 'Novo projeto' })).not.toBeInTheDocument()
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

  it('explica quando o projeto não existe', async () => {
    open('/projetos/7', { 'GET /projects/7': () => apiError(404, 'not_found', 'Não encontrado.') })
    expect(
      await screen.findByRole('heading', { name: 'Projeto não encontrado' }),
    ).toBeInTheDocument()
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
    const changes = { status: ['in_progress', 'on_hold'], reason: 'Férias.' }
    expect(details(entry({ action: 'project.held', changes }))).toEqual(['Férias.'])
  })
})
