import { useState } from 'react'
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
  type NavigateOptions,
  type To,
} from 'react-router'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { LoadError } from '@/components/ui/LoadError'
import { Message } from '@/components/ui/Message'
import { Pager } from '@/components/ui/Pager'
import { SearchBox } from '@/components/ui/SearchBox'
import { useMe } from '@/features/auth/api'
import { formatDay } from '@/lib/format'
import { oneOf } from '@/lib/one-of'
import { useMediaQuery } from '@/lib/use-media-query'

import { useIdeas, type IdeaFilters, type IdeaSummary } from './api'
import { NewIdeaDialog } from './dialogs'
import { IdeaDetail } from './IdeaDetail'
import { IDEA_STATUSES } from './labels'

/** O endereço guarda a ideia aberta e os filtros. Valores que não existem são ignorados. */
function readFilters(params: URLSearchParams): IdeaFilters {
  return {
    search: params.get('busca') || undefined,
    status: oneOf(IDEA_STATUSES, params.get('status')),
    page: Number(params.get('pagina')) || undefined,
  }
}

type Notice = {
  text: string
  /** A ideia que estava aberta: o aviso é sobre outra e espera ela sair da tela. */
  after?: number
}

/** Lista e detalhe lado a lado; em telas menores, um de cada vez. */
export function IdeasPage() {
  const { data: me } = useMe()
  const navigate = useNavigate()
  const { ideaId } = useParams()
  const [params] = useSearchParams()
  const wide = useMediaQuery('(min-width: 1024px)')
  const filters = readFilters(params)
  const ideas = useIdeas(filters)
  const [creating, setCreating] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)

  const chosen = Number(ideaId) || undefined
  // Com espaço para as duas colunas, a primeira ideia já aparece aberta.
  const openId = chosen ?? (wide ? ideas.data?.results[0]?.id : undefined)
  const filtered = Boolean(filters.search ?? filters.status)
  const listAddress = { pathname: '/ideias', search: params.toString() }

  const change = (name: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    if (name !== 'pagina') next.delete('pagina')
    setNotice(null)
    // Volta para a lista: a ideia aberta pode não estar no novo resultado.
    void navigate(
      { pathname: '/ideias', search: next.toString() },
      { replace: name !== 'pagina', flushSync: true },
    )
  }
  const announce = (text: string | null) => setNotice(text ? { text } : null)
  const leave = (to: To, text: string, options?: NavigateOptions) => {
    setNotice({ text, after: openId })
    void navigate(to, options)
  }
  const message = notice && (!notice.after || notice.after !== openId) && (
    <Message tone="success">{notice.text}</Message>
  )

  return (
    <>
      <title>Ideias | Gestão de Projetos</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight">Ideias</h1>
        {me?.permissions.includes('tasks.work') && (
          <Button onClick={() => setCreating(true)}>Nova ideia</Button>
        )}
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className={`space-y-4 ${chosen ? 'hidden lg:block' : ''}`}>
          {!openId && message}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-[minmax(0,1fr)_10.5rem]">
            <SearchBox
              label="Buscar ideia ou autor"
              value={filters.search ?? ''}
              onChange={(value) => change('busca', value)}
            />
            <Select
              aria-label="Status"
              value={filters.status ?? ''}
              onChange={(event) => change('status', event.target.value)}
            >
              <option value="">Todos os status</option>
              {Object.entries(IDEA_STATUSES).map(([value, { label }]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          {ideas.isPending && <p className="text-ink-muted">Carregando as ideias…</p>}
          {ideas.isError && !ideas.data && (
            <LoadError error={ideas.error} onRetry={() => void ideas.refetch()} />
          )}
          {ideas.data &&
            (ideas.data.count === 0 ? (
              <NoIdeas filtered={filtered} />
            ) : (
              <div
                aria-busy={ideas.isPlaceholderData}
                className={ideas.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}
              >
                <IdeaList
                  ideas={ideas.data.results}
                  openId={openId}
                  search={params.toString()}
                  keepScroll={wide}
                  onOpen={() => setNotice(null)}
                />
                <Pager
                  page={filters.page ?? 1}
                  total={ideas.data.count}
                  noun="ideias"
                  onChange={(page) => change('pagina', page > 1 ? String(page) : '')}
                />
              </div>
            ))}
        </div>

        {openId && (
          // Rola por conta própria: a ideia aberta fica à vista em qualquer ponto da lista.
          <div
            key={openId}
            className="rounded-lg border border-line bg-surface p-6 sm:p-8 lg:sticky lg:top-8 lg:max-h-[calc(100dvh-4rem)] lg:overflow-y-auto"
          >
            <Link
              to={listAddress}
              className="-mt-2 mb-3 inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline lg:hidden"
            >
              Voltar para ideias
            </Link>
            {message && <div className="mb-6">{message}</div>}
            <IdeaDetail
              id={openId}
              announce={announce}
              onDeleted={(text) => leave(listAddress, text, { replace: true })}
            />
          </div>
        )}
      </div>

      {creating && (
        <NewIdeaDialog
          onClose={() => setCreating(false)}
          onCreated={(idea) => {
            setCreating(false)
            // Sem os filtros, para que ela apareça na lista.
            leave(`/ideias/${idea.id}`, 'Ideia registrada.')
          }}
        />
      )}
    </>
  )
}

function NoIdeas({ filtered }: { filtered: boolean }) {
  return filtered ? (
    <div>
      <p className="font-medium">Nenhuma ideia corresponde aos filtros.</p>
      <Link to="/ideias" className="mt-2 inline-block font-medium text-accent underline">
        Limpar filtros
      </Link>
    </div>
  ) : (
    <div>
      <p className="font-medium">Nenhuma ideia registrada.</p>
      <p className="mt-1 text-ink-muted">
        Registre um problema que valha resolver. A coordenação avalia, e as aprovadas podem virar
        projeto.
      </p>
    </div>
  )
}

type IdeaListProps = {
  ideas: readonly IdeaSummary[]
  openId: number | undefined
  search: string
  keepScroll: boolean
  onOpen: () => void
}

function IdeaList({ ideas, openId, search, keepScroll, onOpen }: IdeaListProps) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
      {ideas.map(({ id, title, status, author, created_at }) => (
        <li key={id}>
          <Link
            to={{ pathname: `/ideias/${id}`, search }}
            aria-current={id === openId ? 'true' : undefined}
            preventScrollReset={keepScroll}
            onClick={onOpen}
            className="block px-5 py-4 transition-colors -outline-offset-2 hover:bg-canvas aria-[current=true]:bg-canvas aria-[current=true]:shadow-[inset_3px_0_0_var(--color-accent)]"
          >
            <span className="block font-semibold break-words">{title}</span>
            <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <Badge tone={IDEA_STATUSES[status].tone}>{IDEA_STATUSES[status].label}</Badge>
              <span className="text-ink-muted">
                {author.full_name}, <time dateTime={created_at}>{formatDay(created_at)}</time>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
