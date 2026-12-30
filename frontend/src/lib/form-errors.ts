import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'

import { ApiError } from './api/client'

/**
 * Leva os erros da API aos campos do formulário.
 * Devolve a mensagem geral quando o erro não é de nenhum campo visível.
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: Path<T>[],
): string | null {
  if (!(error instanceof ApiError)) return 'Algo deu errado. Tente novamente.'
  const matched = fields.filter((field) => error.fields[field]?.length)
  matched.forEach((field, index) => {
    setError(field, { message: error.fields[field]?.join(' ') }, { shouldFocus: index === 0 })
  })
  if (matched.length > 0) return null
  return Object.values(error.fields).flat().join(' ') || error.message
}
