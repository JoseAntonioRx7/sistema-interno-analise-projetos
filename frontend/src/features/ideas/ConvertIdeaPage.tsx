import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'

import { LoadError } from '@/components/ui/LoadError'
import { ProjectForm, type InitialProject } from '@/features/projects/ProjectForm'

import { useConvertIdea, useIdea, type Idea } from './api'

export function ConvertIdeaPage() {
  const id = Number(useParams().ideaId)
  const idea = useIdea(id)
  if (idea.data) return <ConvertIdea idea={idea.data} />
  if (idea.isError) return <LoadError error={idea.error} onRetry={() => void idea.refetch()} />
  return <p className="text-ink-muted">Carregando a ideia…</p>
}

/** De onde vem cada campo do projeto (docs/01, seção 4.4). */
const fromIdea = (idea: Idea): InitialProject => ({
  name: idea.title,
  objective: idea.expected_benefits,
  problem: idea.problem,
  description: [idea.description, idea.proposed_solution].filter(Boolean).join('\n\n'),
  notes: '',
  // Uma categoria desativada não vale para projetos novos.
  category: idea.category?.is_active ? idea.category : null,
  priority: 'medium',
  planned_start: null,
  planned_end: null,
})

function ConvertIdea({ idea }: { idea: Idea }) {
  const navigate = useNavigate()
  const convert = useConvertIdea(idea.id)
  // A ideia que preencheu o formulário. Se ela mudar no meio, o servidor recusa.
  const [initial] = useState(idea)
  const back = `/ideias/${idea.id}`

  if (!initial.allowed_actions.includes('convert')) return <Navigate to={back} replace />
  return (
    <>
      <title>{`Converter ${initial.title} | Gestão de Projetos`}</title>
      <h1 className="text-xl font-semibold tracking-tight">Converter em projeto</h1>
      <p className="mt-2 mb-8 max-w-prose text-ink-muted">
        Os campos vieram da ideia “{initial.title}”. Revise antes de criar. O projeto começa em
        planejamento, e a ideia fica só para consulta.
      </p>
      <ProjectForm
        initial={fromIdea(initial)}
        submitLabel="Criar projeto"
        cancelTo={back}
        onSubmit={async (input) => {
          const { project } = await convert.mutateAsync({ ...input, version: initial.version })
          await navigate(project ? `/projetos/${project.id}` : back, {
            replace: true,
            state: { notice: 'Projeto criado a partir da ideia.' },
          })
        }}
      />
    </>
  )
}
