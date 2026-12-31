import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { Activity } from '@/features/activity/api'
import { describe as phrase, details } from '@/features/activity/history'
import { admin, apiError, member, renderApp } from '@/test-utils'

import type { Idea, IdeaSummary } from './api'

const idea: Idea = {
  id: 3,
  title: 'Agenda de visitas',
  status: 'in_review',
  potential: null,
  author: { id: 4, full_name: 'Rui Demo' },
  created_at: '2026-12-22T12:00:00Z',
  description: 'Uma agenda única.',
  problem: 'Visitas em dobro.',
  proposed_solution: 'Agenda por região.',
  expected_benefits: 'Menos remarcações.',
  category: { id: 5, name: 'Dados', is_active: true },
  evaluated_by: null,
  evaluated_at: null,
  decision_reason: '',
  project: null,
  comments: [],
  version: 2,
  allowed_actions: ['edit', 'approve', 'reject', 'comment'],
}
const decided = {
  evaluated_by: { id: 1, full_name: 'Ana Demo' },
  evaluated_at: '2026-12-23T12:00:00Z',
}
const approved: Idea = {
  ...idea,
  ...decided,
  status: 'approved',
  potential: 'high',
  allowed_actions: ['edit', 'evaluate', 'convert', 'comment'],
}
const second: IdeaSummary = { ...idea, id: 8, title: 'Pesquisa após a entrega', status: 'new' }

const page = (results: IdeaSummary[]) =>
  Response.json({ count: results.length, next: null, previous: null, results })

const open = (path: string, handlers = {}, me = admin) =>
  renderApp(path, {
    'GET /auth/me': () => Response.json(me),
    'GET /categories': () => Response.json([{ id: 5, name: 'Dados', is_active: true }]),
    'GET /ideas': () => page([idea, second]),
    'GET /ideas/3': () => Response.json(idea),
    ...handlers,
  })

const heading = (name: string) => screen.findByRole('heading', { name })

describe('central de ideias', () => {
  it('abre a primeira ideia ao lado da lista e marca qual está aberta', async () => {
    open('/ideias')
    await heading('Agenda de visitas')
    expect(screen.getByRole('link', { name: /Agenda de visitas/ })).toHaveAttribute(
      'aria-current',
      'true',
    )
    expect(screen.getByText('Visitas em dobro.')).toBeVisible()
  })

  it('leva os filtros do endereço para a API e ignora status que não existe', async () => {
    const asked: string[] = []
    const list = (request: Request) => {
      asked.push(new URL(request.url).search)
      return page([])
    }
    const { router } = open('/ideias?status=outro&busca=agenda', { 'GET /ideas': list })
    expect(await screen.findByText('Nenhuma ideia corresponde aos filtros.')).toBeVisible()
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'Aprovada')
    await waitFor(() => expect(asked).toEqual(['?search=agenda', '?search=agenda&status=approved']))
    expect(router.state.location.search).toBe('?status=approved&busca=agenda')
  })

  it('sem ideias, explica para que serve a página', async () => {
    open('/ideias', { 'GET /ideas': () => page([]) })
    expect(await screen.findByText('Nenhuma ideia registrada.')).toBeVisible()
  })

  it('quem só consulta não registra, não decide e não comenta', async () => {
    const readOnly = { ...idea, allowed_actions: [] }
    open(
      '/ideias/3',
      { 'GET /ideas/3': () => Response.json(readOnly) },
      { ...member, role: 'viewer', permissions: [] },
    )
    await heading('Agenda de visitas')
    for (const name of [/Nova ideia/, /Aprovar/, /Editar/, /Comentar/]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
  })

  it('avisa quando a ideia do endereço não existe mais', async () => {
    open('/ideias/9', { 'GET /ideas/9': () => apiError(404, 'not_found', 'Não encontrado.') })
    await heading('Ideia não encontrada')
  })
})

describe('registro', () => {
  it('pede só três campos e mostra a ideia criada', async () => {
    let sent: unknown
    const created = { ...idea, id: 11, title: 'Nova demo', status: 'new' }
    const { router } = open(
      '/ideias',
      {
        'POST /ideas': async (request: Request) => {
          sent = await request.json()
          return Response.json(created, { status: 201 })
        },
        'GET /ideas/11': () => Response.json(created),
      },
      member,
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Nova ideia' }))
    const dialog = screen.getByRole('dialog', { name: 'Nova ideia' })
    const save = within(dialog).getByRole('button', { name: 'Registrar ideia' })
    await userEvent.click(save)
    expect(within(dialog).getByText('Informe o problema.')).toBeVisible()
    expect(within(dialog).queryByLabelText(/Solução/)).not.toBeInTheDocument()

    await userEvent.type(within(dialog).getByLabelText('Nome'), 'Nova demo')
    await userEvent.type(within(dialog).getByLabelText('Descrição'), 'O que é.')
    await userEvent.type(within(dialog).getByLabelText('Problema identificado'), 'Por quê.')
    await userEvent.click(save)
    expect(await screen.findByText('Ideia registrada.')).toBeVisible()
    expect(router.state.location.pathname).toBe('/ideias/11')
    expect(sent).toEqual({
      title: 'Nova demo',
      description: 'O que é.',
      problem: 'Por quê.',
      proposed_solution: '',
      expected_benefits: '',
      category: null,
    })
  })

  it('edita com a versão lida e mantém o texto quando há conflito', async () => {
    let sent: unknown
    open('/ideias/3', {
      'PUT /ideas/3': async (request: Request) => {
        sent = await request.json()
        return apiError(409, 'stale_version', 'Outra pessoa alterou esta ideia.')
      },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Editar ideia' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar ideia' })
    await within(dialog).findByRole('option', { name: 'Dados' })
    await userEvent.type(within(dialog).getByLabelText('Nome'), ' 2')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar ideia' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Outra pessoa alterou')
    expect(sent).toMatchObject({ title: 'Agenda de visitas 2', category: 5, version: 2 })
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Agenda de visitas 2')
  })
})

describe('avaliação', () => {
  it('só aprova com o potencial escolhido', async () => {
    let sent: unknown
    let current = idea
    open('/ideias/3', {
      'GET /ideas/3': () => Response.json(current),
      'POST /ideas/3/approve': async (request: Request) => {
        sent = await request.json()
        current = approved
        return Response.json(approved)
      },
    })
    const approve = await screen.findByRole('button', { name: 'Aprovar ideia' })
    await userEvent.click(approve)
    expect(screen.getByText('Escolha o potencial.')).toBeVisible()
    expect(sent).toBeUndefined()

    await userEvent.selectOptions(screen.getByLabelText('Potencial'), 'Alto')
    await userEvent.click(approve)
    expect(await screen.findByText('Ideia aprovada.')).toBeVisible()
    expect(sent).toEqual({ potential: 'high' })
    expect(screen.getByText('Potencial alto')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Converter em projeto' })).toBeVisible()
  })

  it('rejeita com justificativa, que fica à vista', async () => {
    const rejected: Idea = {
      ...idea,
      ...decided,
      status: 'rejected',
      decision_reason: 'Já existe uma agenda.',
      allowed_actions: ['edit', 'evaluate', 'comment'],
    }
    const reject = vi.fn(() => Response.json(rejected))
    let current = idea
    open('/ideias/3', {
      'GET /ideas/3': () => Response.json(current),
      'POST /ideas/3/reject': () => {
        current = rejected
        return reject()
      },
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Rejeitar ideia' }))
    const dialog = screen.getByRole('dialog', { name: 'Rejeitar esta ideia?' })
    const confirm = within(dialog).getByRole('button', { name: 'Rejeitar ideia' })
    await userEvent.click(confirm)
    expect(within(dialog).getByText('Informe a justificativa.')).toBeVisible()
    expect(reject).not.toHaveBeenCalled()

    await userEvent.type(within(dialog).getByLabelText('Justificativa'), 'Já existe uma agenda.')
    await userEvent.click(confirm)
    expect(await screen.findByText('Já existe uma agenda.')).toBeVisible()
    expect(screen.getByText(/Rejeitada por Ana Demo/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Avaliar novamente' })).toBeVisible()
  })
})

describe('conversão', () => {
  it('abre o formulário preenchido e envia o que foi revisado', async () => {
    let sent: unknown
    const { router } = open('/ideias/3/converter', {
      'GET /ideas/3': () => Response.json(approved),
      'POST /ideas/3/convert': async (request: Request) => {
        sent = await request.json()
        return apiError(409, 'invalid_transition', 'Esta ideia já foi convertida.')
      },
    })
    await heading('Converter em projeto')
    await screen.findByRole('option', { name: 'Dados' })
    expect(screen.getByLabelText('Nome')).toHaveValue('Agenda de visitas')
    expect(screen.getByLabelText('Objetivo')).toHaveValue('Menos remarcações.')
    expect(screen.getByLabelText(/Problema/)).toHaveValue('Visitas em dobro.')
    expect(screen.getByLabelText(/Descrição/)).toHaveValue(
      'Uma agenda única.\n\nAgenda por região.',
    )
    expect(screen.getByLabelText(/Categoria/)).toHaveDisplayValue('Dados')

    await userEvent.selectOptions(screen.getByLabelText('Prioridade'), 'Alta')
    await userEvent.click(screen.getByRole('button', { name: 'Criar projeto' }))
    // Um conflito não apaga o que foi revisado.
    expect(await screen.findByRole('alert')).toHaveTextContent('já foi convertida')
    expect(sent).toMatchObject({ name: 'Agenda de visitas', priority: 'high', version: 2 })
    expect(router.state.location.pathname).toBe('/ideias/3/converter')
  })

  it('não abre para uma ideia que não pode ser convertida', async () => {
    const { router } = open('/ideias/3/converter')
    await heading('Agenda de visitas')
    expect(router.state.location.pathname).toBe('/ideias/3')
  })

  it('a ideia convertida leva ao projeto e não oferece mais ações', async () => {
    const converted: Idea = {
      ...approved,
      status: 'converted',
      project: { id: 7, name: 'Agenda única' },
      allowed_actions: [],
    }
    open('/ideias/3', { 'GET /ideas/3': () => Response.json(converted) })
    expect(await screen.findByRole('link', { name: 'Agenda única' })).toHaveAttribute(
      'href',
      '/projetos/7',
    )
    expect(screen.queryByRole('button', { name: /Editar|Converter|Comentar/ })).toBeNull()
  })
})

it('o histórico conta a decisão e o motivo', () => {
  const entry = (values: Partial<Activity>): Activity => ({
    id: 1,
    action: 'idea.approved',
    actor: { id: 1, full_name: 'Ana Demo' },
    target_user: null,
    previous_person: null,
    task: null,
    idea: { id: 3, title: 'Agenda' },
    changes: {},
    created_at: '2026-12-30T12:00:00Z',
    ...values,
  })
  const approval = entry({
    changes: { status: ['in_review', 'approved'], potential: ['', 'high'] },
  })
  expect(phrase(approval)).toBe('aprovou a ideia “Agenda”')
  expect(details(approval)).toEqual(['Potencial: de vazio para alto'])
  const rejection = entry({
    action: 'idea.rejected',
    changes: { status: ['in_review', 'rejected'], reason: 'Já existe.' },
  })
  expect(phrase(rejection)).toBe('rejeitou a ideia “Agenda”')
  expect(details(rejection)).toEqual(['Já existe.'])
  expect(phrase(entry({ action: 'idea.converted' }))).toBe('converteu a ideia “Agenda” em projeto')
  const edit = entry({
    action: 'idea.updated',
    changes: { title: ['Agenda', 'Agenda única'], proposed_solution: ['', 'Texto'] },
  })
  expect(details(edit)).toEqual([
    'Nome: de Agenda para Agenda única',
    'Solução proposta: texto alterado',
  ])
})
