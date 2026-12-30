import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

/**
 * Aviso enviado pela página anterior: `navigate(destino, { state: { notice } })`.
 * Sai do histórico do navegador logo na chegada, para não reaparecer ao recarregar.
 */
export function useArrivalNotice(): string | null {
  const { pathname, search, state } = useLocation()
  const navigate = useNavigate()
  const incoming = (state as { notice?: string } | null)?.notice ?? null
  const [notice] = useState(incoming)

  useEffect(() => {
    if (incoming) void navigate(pathname + search, { replace: true, state: null })
  }, [incoming, navigate, pathname, search])

  return notice
}
