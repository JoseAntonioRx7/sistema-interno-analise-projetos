import { Navigate, Outlet, useLocation, useOutletContext } from 'react-router'

import { Button } from '@/components/ui/Button'
import { AccountPage } from '@/features/account/AccountPage'
import { useMe, type Me, type Permission } from '@/features/auth/api'

import { AppShell } from './AppShell'

/** Descobre quem está conectado antes de mostrar qualquer página. */
export function Root() {
  const me = useMe()
  if (me.data !== undefined) return <Outlet />
  if (me.isPending) {
    return (
      <p role="status" className="p-12 text-ink-muted">
        Carregando…
      </p>
    )
  }
  return (
    <main className="mx-auto max-w-5xl px-6 py-24 sm:px-12">
      <title>Sem conexão | Gestão de Projetos</title>
      <h1 className="text-xl font-semibold tracking-tight">Não foi possível abrir o sistema</h1>
      <p className="mt-3 text-ink-muted">{me.error.message}</p>
      <Button className="mt-8" pending={me.isFetching} onClick={() => void me.refetch()}>
        Tentar de novo
      </Button>
    </main>
  )
}

/** Área interna. Quem não entrou vai para a página de entrada e depois volta para cá. */
export function PrivateArea() {
  const { data: me } = useMe()
  const { pathname, search } = useLocation()
  if (!me) return <Navigate to="/entrar" replace state={{ from: pathname + search }} />
  return <AppShell me={me} />
}

/** Só evita mostrar uma página inútil. Quem protege os dados é o backend. */
export function RequirePermission({ permission }: { permission: Permission }) {
  const me = useOutletContext<Me>()
  return me.permissions.includes(permission) ? <Outlet context={me} /> : <Navigate to="/" replace />
}

export function Home() {
  const me = useOutletContext<Me>()
  const target = me.permissions.includes('team.view') ? '/equipe' : '/minha-conta'
  return <Navigate to={target} replace />
}

export function Account() {
  return <AccountPage me={useOutletContext<Me>()} />
}
