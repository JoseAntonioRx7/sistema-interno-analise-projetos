import createClient from 'openapi-fetch'

import type { components, paths } from './schema'

export type Schemas = components['schemas']

function csrfToken(): string {
  return /(?:^|; )csrftoken=([^;]+)/.exec(document.cookie)?.[1] ?? ''
}

/** Cliente da API. Rotas e tipos vêm do contrato gerado pelo backend. */
export const api = createClient<paths>({
  baseUrl: window.location.origin,
  // Busca o fetch a cada chamada, para que os testes possam substituí-lo.
  fetch: (request) => globalThis.fetch(request),
})

api.use({
  onRequest({ request }) {
    if (request.method !== 'GET') request.headers.set('X-CSRFToken', csrfToken())
    return request
  },
})

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields: Record<string, string[]>

  constructor(
    status: number,
    code: string,
    message: string,
    fields: Record<string, string[]> = {},
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

type ErrorBody = { code: string; message: string; fields: Record<string, string[]> }

function isErrorBody(body: unknown): body is ErrorBody {
  return typeof body === 'object' && body !== null && 'code' in body && 'message' in body
}

/** Devolve os dados ou lança ApiError, qualquer que seja a origem da falha. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result
  try {
    result = await call
  } catch {
    throw new ApiError(0, 'network', 'Sem conexão com o servidor. Verifique sua rede.')
  }
  const { data, error, response } = result
  if (response.ok) return data as T
  if (isErrorBody(error)) {
    throw new ApiError(response.status, error.code, error.message, error.fields)
  }
  throw new ApiError(
    response.status,
    'unexpected',
    'O servidor não respondeu como esperado. Tente novamente em instantes.',
  )
}
