import { Button } from '@/components/ui/Button'

/** Um erro ao montar a tela, ou uma parte dela que não carregou depois de uma atualização. */
export function ErrorPage() {
  return (
    <main className="mx-auto max-w-lg px-6 py-24">
      <title>Erro | Gestão de Projetos</title>
      <h1 className="text-xl font-semibold tracking-tight">Esta tela não abriu</h1>
      <p className="mt-3 text-ink-muted">
        O que já estava salvo continua salvo. Recarregue a página e, se o problema continuar, avise
        um administrador.
      </p>
      <Button className="mt-6" onClick={() => window.location.reload()}>
        Recarregar a página
      </Button>
    </main>
  )
}
