import type { ReactNode } from 'react'

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="hidden flex-col justify-between bg-accent p-12 text-on-accent lg:flex">
        <p className="font-semibold">Gestão de Projetos</p>
        <p className="max-w-[18ch] text-2xl font-medium tracking-tight">
          O que está sendo feito, por quem e até quando.
        </p>
      </aside>
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <p className="flex items-center gap-3 font-semibold lg:hidden">
          <img src="/icon.svg" alt="" className="size-7" />
          Gestão de Projetos
        </p>
        <div className="my-auto w-full max-w-sm py-12 lg:mx-auto">{children}</div>
      </main>
    </div>
  )
}
