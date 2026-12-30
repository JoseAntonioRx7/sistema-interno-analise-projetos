import { useSystemStatus } from './use-system-status'

type View = { title: string; detail: string; mark: string }

const CHECKING: View = {
  title: 'Verificando o sistema',
  detail: 'Consultando o servidor e o banco de dados.',
  mark: 'bg-line',
}
const OK: View = {
  title: 'O sistema está no ar',
  detail: 'Servidor e banco de dados respondem. O login chega na próxima etapa.',
  mark: 'bg-success',
}
const DATABASE_UNAVAILABLE: View = {
  title: 'O banco de dados não responde',
  detail: 'O servidor está no ar, mas não alcança o banco. Confira se o PostgreSQL está ligado.',
  mark: 'bg-warning',
}
const SERVER_UNAVAILABLE: View = {
  title: 'O servidor não responde',
  detail: 'Confira se o backend está ligado e verifique de novo.',
  mark: 'bg-danger',
}

/** Página provisória da Etapa 0. A tela de login ocupa este lugar na Etapa 1. */
export function SystemStatusPage() {
  const { data, isError, isFetching, refetch } = useSystemStatus()

  let view = CHECKING
  if (!isFetching) {
    if (isError) view = SERVER_UNAVAILABLE
    else if (data === 'database-unavailable') view = DATABASE_UNAVAILABLE
    else if (data === 'ok') view = OK
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-6 py-8 sm:px-12 sm:py-12">
      <p className="flex items-center gap-3 font-semibold">
        <img src="/icon.svg" alt="" className="size-7" />
        Gestão de Projetos
      </p>

      <div className="my-auto grid grid-cols-[4px_1fr] gap-x-6 py-16">
        <span
          aria-hidden="true"
          className={`rounded-full transition-colors duration-300 ease-out ${view.mark}`}
        />
        <div>
          <div role="status">
            <h1 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
              {view.title}
            </h1>
            <p className="mt-3 max-w-prose text-ink-muted">{view.detail}</p>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="mt-8 min-h-11 rounded-md border border-control bg-surface px-4 text-sm font-medium transition-colors hover:border-accent hover:bg-accent-soft disabled:cursor-default disabled:opacity-60"
          >
            Verificar de novo
          </button>
        </div>
      </div>
    </main>
  )
}
