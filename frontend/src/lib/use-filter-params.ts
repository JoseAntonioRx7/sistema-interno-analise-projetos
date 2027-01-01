import { useSearchParams } from 'react-router'

/** Filtros guardados no endereço. Mudar um deles volta para a primeira página. */
export function useFilterParams() {
  const [params, setParams] = useSearchParams()
  const change = (name: string, value: string) =>
    setParams(
      (current) => {
        if (value) current.set(name, value)
        else current.delete(name)
        if (name !== 'pagina') current.delete('pagina')
        return current
      },
      // Síncrono: os campos refletem o endereço e, sem isso, voltariam atrás por um instante.
      { replace: name !== 'pagina', flushSync: true, preventScrollReset: name !== 'pagina' },
    )
  return { params, change, clear: (kept = {}) => setParams(kept) }
}
