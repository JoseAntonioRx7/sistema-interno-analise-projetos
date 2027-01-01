import {
  CircleUser,
  Folder,
  LayoutDashboard,
  Lightbulb,
  ListChecks,
  Menu,
  Tag,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'

import { Message } from '@/components/ui/Message'
import { useLogout, type Me, type Permission } from '@/features/auth/api'
import { ROLES } from '@/features/team/labels'

type NavItem = { to: string; label: string; icon: LucideIcon; permission?: Permission }

// Só entra aqui o que já funciona.
const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projetos', label: 'Projetos', icon: Folder },
  {
    to: '/minhas-atividades',
    label: 'Minhas atividades',
    icon: ListChecks,
    permission: 'tasks.work',
  },
  { to: '/ideias', label: 'Ideias', icon: Lightbulb },
  { to: '/equipe', label: 'Equipe', icon: Users, permission: 'team.view' },
  { to: '/categorias', label: 'Categorias', icon: Tag, permission: 'categories.manage' },
  { to: '/minha-conta', label: 'Minha conta', icon: CircleUser },
]

function Navigation({ me, onNavigate }: { me: Me; onNavigate?: () => void }) {
  const logout = useLogout()
  const items = NAV.filter((item) => !item.permission || me.permissions.includes(item.permission))

  return (
    <div className="flex h-full flex-col p-4">
      <p className="flex min-h-11 items-center gap-3 px-3 font-semibold">
        <img src="/icon.svg" alt="" className="size-6" />
        Gestão de Projetos
      </p>
      <nav aria-label="Principal" className="mt-6">
        <ul className="space-y-1">
          {items.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                onClick={onNavigate}
                className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors hover:bg-canvas aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent"
              >
                <Icon aria-hidden="true" className="size-5" strokeWidth={1.75} />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-auto border-t border-line px-3 pt-4 text-sm">
        {logout.isError && <Message tone="danger">{logout.error.message}</Message>}
        <p className="font-medium">{me.full_name}</p>
        <p className="text-ink-muted">{ROLES[me.role].label}</p>
        <button
          type="button"
          disabled={logout.isPending}
          onClick={() => logout.mutate()}
          className="mt-1 min-h-11 font-medium text-accent hover:underline"
        >
          Sair
        </button>
      </div>
    </div>
  )
}

export function AppShell({ me }: { me: Me }) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#conteudo"
        className="sr-only rounded-md bg-surface px-4 py-3 font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-10"
      >
        Ir para o conteúdo
      </a>

      <header className="flex items-center justify-between border-b border-line bg-surface py-2 pr-2 pl-6 lg:hidden">
        <p className="flex items-center gap-3 font-semibold">
          <img src="/icon.svg" alt="" className="size-6" />
          Gestão de Projetos
        </p>
        <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <Dialog.Trigger
            aria-label="Abrir menu"
            className="grid size-11 place-items-center rounded-md hover:bg-canvas"
          >
            <Menu aria-hidden="true" className="size-5" />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 animate-fade bg-ink/40" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-y-0 left-0 w-72 max-w-[85vw] animate-fade bg-surface"
            >
              <Dialog.Title className="sr-only">Menu</Dialog.Title>
              <Navigation me={me} onNavigate={() => setMenuOpen(false)} />
              <Dialog.Close
                aria-label="Fechar menu"
                className="absolute top-4 right-3 grid size-11 place-items-center rounded-md hover:bg-canvas"
              >
                <X aria-hidden="true" className="size-5" />
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </header>

      <aside className="sticky top-0 hidden h-dvh border-r border-line bg-surface lg:block">
        <Navigation me={me} />
      </aside>

      <main id="conteudo" tabIndex={-1} className="px-6 py-8 outline-none sm:px-10 lg:py-12">
        <div className="mx-auto max-w-5xl">
          <Outlet context={me} />
        </div>
      </main>
    </div>
  )
}
