import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { SystemStatusPage } from './SystemStatusPage'

const json = (body: unknown, status = 200) => Response.json(body, { status })

function renderPage(fetchMock: typeof fetch) {
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SystemStatusPage />
    </QueryClientProvider>,
  )
}

describe('SystemStatusPage', () => {
  it('mostra a verificação em andamento', () => {
    renderPage(vi.fn(() => new Promise<Response>(() => undefined)))
    expect(screen.getByRole('heading')).toHaveTextContent('Verificando o sistema')
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it.each([
    ['tudo responde', () => json({ database: 'ok' }), 'O sistema está no ar'],
    [
      'o banco está fora',
      () => json({ database: 'unavailable' }, 503),
      'O banco de dados não responde',
    ],
    [
      'o proxy devolve um erro sem JSON',
      () => new Response('Bad gateway', { status: 502 }),
      'O servidor não responde',
    ],
    ['a rede falha', () => Promise.reject(new TypeError('rede')), 'O servidor não responde'],
  ])('informa quando %s', async (_case, respond, title) => {
    renderPage(vi.fn(async () => respond()))
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
  })

  it('verifica de novo a pedido da pessoa', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ database: 'unavailable' }, 503))
      .mockResolvedValueOnce(json({ database: 'ok' }))
    renderPage(fetchMock)
    await screen.findByRole('heading', { name: 'O banco de dados não responde' })
    await userEvent.click(screen.getByRole('button', { name: 'Verificar de novo' }))
    expect(await screen.findByRole('heading', { name: 'O sistema está no ar' })).toBeInTheDocument()
  })
})
