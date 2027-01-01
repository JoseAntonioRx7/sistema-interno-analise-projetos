import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { vi } from 'vitest'

import { createQueryClient } from '@/app/query-client'
import { routes } from '@/app/router'
import type { Me } from '@/features/auth/api'
import type { Dashboard } from '@/features/dashboard/api'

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

/** A página inicial sem nada cadastrado, para quem só passa por ela. */
export const emptyDashboard: Dashboard = {
  totals: {
    in_progress: 0,
    available: 0,
    on_hold: 0,
    blocked: 0,
    late: 0,
    open_tasks: 0,
    late_tasks: 0,
  },
  attention: { count: 0, results: [] },
  pace: { count: 0, results: [] },
  upcoming: { count: 0, results: [] },
  completed: { projects: 0, tasks: 0, on_time: 0, with_deadline: 0 },
  activity: [],
}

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
