import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { vi } from 'vitest'

import { createQueryClient } from '@/app/query-client'
import { routes } from '@/app/router'
import type { Me } from '@/features/auth/api'

export const admin: Me = {
  id: 1,
  full_name: 'Ana Demo',
  email: 'ana@demo.local',
  role: 'admin',
  permissions: [
    'team.view',
    'users.manage',
    'projects.create',
    'categories.manage',
    'tasks.work',
    'ideas.evaluate',
  ],
}
export const member: Me = { ...admin, role: 'member', permissions: ['tasks.work'] }

export const apiError = (status: number, code: string, message: string, fields = {}) =>
  Response.json({ code, message, fields }, { status })
export const signedOut = () => apiError(401, 'not_authenticated', 'Entre para continuar.')

type Handler = (request: Request) => Response | Promise<Response>

/** Abre a aplicação inteira em um endereço, com as respostas da API indicadas. */
export function renderApp(path: string, handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (request: Request) => {
    const route = `${request.method} ${new URL(request.url).pathname.replace('/api/v1', '')}`
    const handler = handlers[route]
    if (!handler) throw new Error(`Chamada sem resposta definida: ${route}`)
    return handler(request)
  })
  vi.stubGlobal('fetch', fetchMock)
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { router, fetchMock }
}
