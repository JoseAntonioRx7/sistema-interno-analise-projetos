import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { admin, apiError, renderApp } from '@/test-utils'

import type { User } from './api'

const base: User = {
  id: 2,
  full_name: 'José Álvares',
  email: 'jose@demo.local',
  role: 'member',
  status: 'active',
  last_login: '2026-12-30T12:00:00Z',
  allowed_actions: ['edit', 'change_role', 'create_link', 'deactivate'],
}
const users: User[] = [
  { ...base, id: 1, full_name: 'Ana Demo', email: 'ana@demo.local', allowed_actions: ['edit'] },
  base,
  { ...base, id: 3, full_name: 'Bia', email: 'bia@demo.local', status: 'invited' },
  { ...base, id: 4, full_name: 'Caio', status: 'inactive', allowed_actions: ['reactivate'] },
]

const open = (handlers = {}, me = admin, list = users) =>
  renderApp('/equipe', {
    'GET /auth/me': () => Response.json(me),
    'GET /users': () => Response.json(list),
    ...handlers,
  })
const openMenu = async (name: string) =>
  userEvent.click(await screen.findByRole('button', { name: `Ações para ${name}` }))
const menuItems = () => screen.getAllByRole('menuitem').map((item) => item.textContent)

describe('equipe', () => {
  it('oferece só as ações que o servidor permite', async () => {
    open()
    await openMenu('José Álvares')
    expect(menuItems()).toEqual(['Editar', 'Redefinir senha', 'Desativar conta'])
    await userEvent.keyboard('{Escape}')
    await openMenu('Bia')
    expect(menuItems()).toContain('Gerar novo convite')
    await userEvent.keyboard('{Escape}')
    await openMenu('Caio')
    expect(menuItems()).toEqual(['Reativar conta'])
  })

  it('para o coordenador, é só consulta', async () => {
    const readOnly = users.map((user) => ({ ...user, allowed_actions: [] }))
    open({}, { ...admin, role: 'coordinator', permissions: ['team.view'] }, readOnly)
    await screen.findByText('José Álvares')
    expect(screen.queryByRole('button', { name: 'Convidar pessoa' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ações para/ })).not.toBeInTheDocument()
  })

  it('busca sem exigir acentos e permite limpar os filtros', async () => {
    open()
    const search = await screen.findByRole('searchbox')
    await userEvent.type(search, 'jose alv')
    expect(screen.getAllByRole('rowheader')).toHaveLength(1)
    await userEvent.type(search, 'zzz')
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(4)
  })

  it('no convite, mostra o e-mail repetido no próprio campo', async () => {
    open({
      'POST /users': () =>
        apiError(400, 'invalid', 'Revise.', { email: ['Já existe uma conta com este e-mail.'] }),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Convidar pessoa' }))
    const dialog = within(screen.getByRole('dialog'))
    await userEvent.type(dialog.getByLabelText('Nome completo'), 'Ana')
    await userEvent.type(dialog.getByLabelText('E-mail'), 'ana@demo.local')
    await userEvent.click(dialog.getByRole('button', { name: 'Criar convite' }))
    expect(await dialog.findByText('Já existe uma conta com este e-mail.')).toBeInTheDocument()
    expect(dialog.getByLabelText('E-mail')).toHaveFocus()
  })

  it('não deixa a pessoa mudar o próprio perfil', async () => {
    open()
    await openMenu('Ana Demo')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Editar' }))
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.queryByRole('radio')).not.toBeInTheDocument()
    expect(dialog.getByText(/Só outro administrador/)).toBeInTheDocument()
  })

  it('mostra no diálogo o conflito informado pelo servidor', async () => {
    open({
      'POST /users/2/deactivate': () => apiError(409, 'status_changed', 'A situação mudou.'),
    })
    await openMenu('José Álvares')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Desativar conta' }))
    await userEvent.click(screen.getByRole('button', { name: 'Desativar conta' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('A situação mudou.')
  })
})
