import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { admin, apiError, member, renderApp, signedOut } from '@/test-utils'

const heading = (name: string) => screen.findByRole('heading', { name })

async function fillLogin() {
  await userEvent.type(await screen.findByLabelText('E-mail'), 'ana@demo.local')
  await userEvent.type(screen.getByLabelText('Senha'), 'qualquer')
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
}

describe('entrada', () => {
  it('leva quem não entrou ao login e depois de volta à página pedida', async () => {
    const { router } = renderApp('/minha-conta', {
      'GET /auth/me': signedOut,
      'POST /auth/login': () => Response.json(admin),
    })
    await heading('Entrar')
    await fillLogin()
    expect(await heading('Minha conta')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/minha-conta')
  })

  it('mostra a mensagem do servidor quando a entrada é recusada', async () => {
    renderApp('/entrar', {
      'GET /auth/me': signedOut,
      'POST /auth/login': () => apiError(400, 'invalid_credentials', 'E-mail ou senha incorretos.'),
    })
    await fillLogin()
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.')
  })

  it('aponta os campos vazios sem chamar o servidor', async () => {
    const { fetchMock } = renderApp('/entrar', { 'GET /auth/me': signedOut })
    await userEvent.click(await screen.findByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Informe seu e-mail.')).toBeInTheDocument()
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('oferece nova tentativa quando o servidor não responde', async () => {
    let online = false
    renderApp('/entrar', {
      'GET /auth/me': () => {
        if (!online) return new Response('Bad gateway', { status: 418 })
        return signedOut()
      },
    })
    await heading('Não foi possível abrir o sistema')
    online = true
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await heading('Entrar')).toBeInTheDocument()
  })

  it('volta ao login quando a sessão termina no meio do uso', async () => {
    const { router } = renderApp('/equipe', {
      'GET /auth/me': () => Response.json(admin),
      'GET /users': signedOut,
    })
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'))
  })
})

describe('permissões na navegação', () => {
  it('não mostra a equipe a integrantes, nem pelo endereço', async () => {
    const { router } = renderApp('/equipe', {
      'GET /auth/me': () => Response.json(member),
      'GET /projects': () => Response.json({ count: 0, next: null, previous: null, results: [] }),
      'GET /categories': () => Response.json([]),
    })
    await heading('Projetos')
    expect(router.state.location.pathname).toBe('/projetos')
    expect(screen.queryByRole('link', { name: 'Equipe' })).not.toBeInTheDocument()
  })
})

describe('link de acesso', () => {
  it('explica quando o link não vale mais', async () => {
    renderApp('/definir-senha#1.abc', {
      'GET /auth/me': signedOut,
      'POST /auth/check-link': () => apiError(400, 'invalid_link', 'Este link expirou.'),
    })
    await heading('Não foi possível usar este link')
    expect(screen.getByText('Este link expirou.')).toBeInTheDocument()
  })

  it('envia o código do link e mostra na senha o motivo da recusa', async () => {
    let sent: unknown
    renderApp('/definir-senha#1.abc', {
      'GET /auth/me': signedOut,
      'POST /auth/check-link': () =>
        Response.json({ full_name: 'Bia Demo', email: 'bia@demo.local' }),
      'POST /auth/set-password': async (request) => {
        sent = await request.json()
        return apiError(400, 'invalid', 'Revise.', { password: ['Senha muito comum.'] })
      },
    })
    await userEvent.type(await screen.findByLabelText('Nova senha'), 'senha')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar e entrar' }))
    expect(await screen.findByText('Senha muito comum.')).toBeInTheDocument()
    expect(sent).toEqual({ key: '1.abc', password: 'senha' })
  })

  it('avisa quando outra pessoa está conectada no navegador', async () => {
    renderApp('/definir-senha#1.abc', {
      'GET /auth/me': () => Response.json(admin),
      'POST /auth/check-link': () =>
        Response.json({ full_name: 'Bia Demo', email: 'bia@demo.local' }),
    })
    expect(await screen.findByText(/conectado como Ana Demo/)).toBeInTheDocument()
  })
})
