import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { admin, apiError, emptyDashboard, renderApp } from '@/test-utils'

import type { AttentionItem, Dashboard, RecentEntry } from './api'

const project: AttentionItem = {
  id: 7,
  name: 'Portal',
  objective: 'Atender melhor.',
  status: 'in_progress',
  priority: 'high',
  category: null,
  leader: { id: 2, full_name: 'Lia Demo' },
  planned_end: '2026-12-23',
  days_late: 7,
  progress: { done: 8, total: 12, percent: 66, elapsed_percent: 100 },
  allowed_actions: [],
  reasons: ['late'],
  days_left: -7,
  days_in_status: 30,
  status_reason: '',
}
const entry: RecentEntry = {
  id: 1,
  action: 'project.blocked',
  actor: { id: 2, full_name: 'Lia Demo' },
  target_user: null,
  previous_person: null,
  task: null,
  idea: null,
  changes: {},
  created_at: new Date(Date.now() - 25 * 60_000).toISOString(),
  project: { id: 8, name: 'Fiscal' },
}
const board: Dashboard = {
  ...emptyDashboard,
  totals: { ...emptyDashboard.totals, in_progress: 4, late: 1, open_tasks: 39, late_tasks: 6 },
  attention: { count: 1, results: [project] },
  pace: { count: 1, results: [project] },
  completed: { projects: 3, tasks: 17, on_time: 1, with_deadline: 2 },
  activity: [entry],
}

function open(data: Partial<Dashboard> = {}, path = '/', handlers = {}) {
  const queries: string[] = []
  const app = renderApp(path, {
    'GET /auth/me': () => Response.json(admin),
    'GET /people': () => Response.json([{ id: 2, full_name: 'Lia Demo', leading: 2 }]),
    'GET /dashboard': (request) => {
      queries.push(new URL(request.url).search)
      return Response.json({ ...board, ...data })
    },
    ...handlers,
  })
  return { ...app, queries }
}

const section = async (title: string) => {
  const heading = await screen.findByRole('heading', { name: title })
  return within(heading.closest('section') as HTMLElement)
}

describe('dashboard', () => {
  it('leva cada total à lista com os mesmos filtros', async () => {
    open({}, '/?lider=2&prioridade=high')
    expect(await screen.findByRole('link', { name: '4 Em andamento' })).toHaveAttribute(
      'href',
      '/projetos?lider=2&prioridade=high&status=in_progress',
    )
    expect(screen.getByRole('link', { name: '1 Atrasados' })).toHaveAttribute(
      'href',
      '/projetos?lider=2&prioridade=high&atrasados=1',
    )
    // Zero não abre uma lista vazia.
    expect(screen.queryByRole('link', { name: /Bloqueados/ })).not.toBeInTheDocument()
    expect(screen.getByText('6 em atraso')).toBeInTheDocument()
  })

  it.each<[string, Partial<AttentionItem>, string[]]>([
    ['atrasado', {}, ['O prazo venceu há 7 dias. Faltam 4 tarefas.']],
    [
      'atrasado e bloqueado',
      {
        reasons: ['late', 'blocked'],
        days_left: -1,
        days_in_status: 9,
        status_reason: 'Falta o certificado.',
      },
      ['O prazo venceu há 1 dia. Faltam 4 tarefas.', 'Bloqueado há 9 dias: Falta o certificado.'],
    ],
    [
      'bloqueado com prazo distante',
      { reasons: ['blocked'], days_left: 20, days_in_status: 0, status_reason: 'Sem acesso.' },
      ['Bloqueado hoje: Sem acesso.'],
    ],
    [
      'crítico sem líder',
      { reasons: ['unclaimed'], days_left: null },
      ['Prioridade crítica e ainda sem líder.'],
    ],
    [
      'prazo hoje, sem tarefas',
      {
        reasons: ['due_soon'],
        days_left: 0,
        progress: { done: 0, total: 0, percent: null, elapsed_percent: 90 },
      },
      ['O prazo vence hoje.'],
    ],
  ])('explica por que precisa de atenção: %s', async (_, values, lines) => {
    open({ attention: { count: 1, results: [{ ...project, ...values }] } })
    const attention = await section('Atenção necessária')
    for (const line of lines) expect(attention.getByText(line)).toBeInTheDocument()
  })

  it('assume um projeto sem sair da página', async () => {
    const available: AttentionItem = {
      ...project,
      status: 'available',
      leader: null,
      reasons: ['unclaimed'],
      allowed_actions: ['claim'],
    }
    open({ attention: { count: 1, results: [available] } })
    await userEvent.click(await screen.findByRole('button', { name: 'Assumir projeto Portal' }))
    expect(screen.getByRole('dialog', { name: 'Assumir Portal?' })).toBeInTheDocument()
  })

  it('mostra seis itens, abre os demais e diz quantos ficaram de fora', async () => {
    const results = Array.from({ length: 20 }, (_, id) => ({ ...project, id, name: `P${id}` }))
    open({ pace: { count: 125, results } })
    const pace = await section('Ritmo dos projetos')
    expect(pace.getAllByRole('listitem')).toHaveLength(6)
    await userEvent.click(pace.getByRole('button', { name: 'Mostrar mais 14' }))
    expect(pace.getAllByRole('listitem')).toHaveLength(20)
    expect(pace.getByText(/Mostrando 20 de 125/)).toBeInTheDocument()
  })

  it('mostra a base da pontualidade e avisa quando não há dados', async () => {
    const { queries, router } = open()
    expect((await section('Concluído')).getByText('1 de 2')).toBeInTheDocument()
    expect(queries.at(-1)).toBe('?days=30')
    await userEvent.selectOptions(screen.getByLabelText(/Período/), 'Últimos 90 dias')
    await waitFor(() => expect(queries.at(-1)).toBe('?days=90'))
    expect(router.state.location.search).toBe('?periodo=90')
  })

  it('não inventa pontualidade sem projetos com prazo', async () => {
    open({ completed: { projects: 1, tasks: 0, on_time: 0, with_deadline: 0 } })
    expect((await section('Concluído')).getByText('Sem dados no período')).toBeInTheDocument()
  })

  it('aponta a origem de cada atividade recente', async () => {
    const idea = { id: 5, title: 'Agenda' }
    open({
      activity: [entry, { ...entry, id: 2, action: 'idea.created', idea, project: null }],
    })
    const activity = await section('Atividade recente')
    expect(activity.getByRole('link', { name: 'Fiscal' })).toHaveAttribute(
      'href',
      '/projetos/8/historico',
    )
    expect(activity.getByRole('link', { name: 'Ver ideia' })).toHaveAttribute('href', '/ideias/5')
    expect(activity.getAllByText('há 25 min')).toHaveLength(2)
  })

  it('orienta quem abre o sistema ainda vazio', async () => {
    open(emptyDashboard)
    expect(await screen.findByText('Ainda não há o que acompanhar.')).toBeInTheDocument()
    expect(screen.queryByText('Atenção necessária')).not.toBeInTheDocument()
  })

  it('com filtro sem resultado, mostra zeros em vez de sistema vazio', async () => {
    open(emptyDashboard, '/?status=blocked')
    expect(await screen.findByText(/Nenhum projeto precisa de atenção/)).toBeInTheDocument()
  })

  it('oferece nova tentativa quando a leitura falha', async () => {
    let failing = true
    open({}, '/', {
      'GET /dashboard': () =>
        failing ? apiError(400, 'invalid', 'Não foi possível ler.') : Response.json(board),
    })
    await screen.findByText('Não foi possível ler.')
    failing = false
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('heading', { name: 'Atenção necessária' })).toBeInTheDocument()
  })
})
