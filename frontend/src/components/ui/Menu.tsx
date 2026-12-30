import { DropdownMenu } from 'radix-ui'
import type { ReactNode } from 'react'

export type MenuItem<Key extends string> = { key: Key; label: string; danger?: boolean }

type Props<Key extends string> = {
  /** O botão que abre o menu. */
  children: ReactNode
  items: MenuItem<Key>[]
  onSelect: (key: Key) => void
}

export function Menu<Key extends string>({ children, items, onSelect }: Props<Key>) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="min-w-52 animate-fade rounded-md border border-line bg-surface p-1 shadow-lg shadow-ink/10"
        >
          {items.map(({ key, label, danger }) => (
            <DropdownMenu.Item
              key={key}
              onSelect={() => onSelect(key)}
              className={`flex min-h-11 cursor-pointer items-center rounded-sm px-3 text-sm outline-none data-highlighted:bg-accent-soft ${danger ? 'text-danger' : ''}`}
            >
              {label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
