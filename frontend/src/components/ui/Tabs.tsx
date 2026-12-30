import { Link } from 'react-router'

export type Tab = { to: string; label: string; current: boolean }

/** Abas que são endereços: dá para abrir em outra janela, compartilhar e voltar. */
export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  return (
    <nav aria-label={label} className="border-b border-line">
      <ul className="-mb-px flex gap-1">
        {tabs.map(({ to, label, current }) => (
          <li key={to}>
            <Link
              to={to}
              aria-current={current ? 'page' : undefined}
              className="flex min-h-11 items-center border-b-2 border-transparent px-3.5 text-sm font-semibold text-ink-muted transition-colors hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-accent"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
