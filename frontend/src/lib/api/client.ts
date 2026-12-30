import createClient from 'openapi-fetch'

import type { paths } from './schema'

/** Cliente da API. Rotas e tipos vêm do contrato gerado pelo backend. */
export const api = createClient<paths>({
  baseUrl: window.location.origin,
  // Busca o fetch a cada chamada, para que os testes possam substituí-lo.
  fetch: (request) => globalThis.fetch(request),
})
