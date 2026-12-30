import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-24 sm:px-12">
      <h1 className="text-xl font-semibold tracking-tight">Página não encontrada</h1>
      <p className="mt-3 text-ink-muted">O endereço pode ter mudado ou estar incompleto.</p>
      <Link to="/" className="mt-6 inline-block font-medium text-accent underline">
        Voltar ao início
      </Link>
    </main>
  )
}
