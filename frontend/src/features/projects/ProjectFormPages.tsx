import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'

import { LoadError } from '@/components/ui/LoadError'

import { useCreateProject, useProject, useUpdateProject, type Project } from './api'
import { ProjectForm } from './ProjectForm'

export function NewProjectPage() {
  const navigate = useNavigate()
  const create = useCreateProject()
  return (
    <>
      <title>Novo projeto | Gestão de Projetos</title>
      <h1 className="text-xl font-semibold tracking-tight">Novo projeto</h1>
      <p className="mt-2 mb-8 text-ink-muted">
        Ele começa em planejamento. Quando estiver definido, publique-o ou inicie-o com um líder.
      </p>
      <ProjectForm
        submitLabel="Criar projeto"
        cancelTo="/projetos"
        onSubmit={async (input) => {
          const project = await create.mutateAsync(input)
          await navigate(`/projetos/${project.id}`, { replace: true })
        }}
      />
    </>
  )
}

export function EditProjectPage() {
  const id = Number(useParams().projectId)
  const project = useProject(id)
  if (project.data) return <EditProject project={project.data} />
  if (project.isError) {
    return <LoadError error={project.error} onRetry={() => void project.refetch()} />
  }
  return <p className="text-ink-muted">Carregando o projeto…</p>
}

function EditProject({ project }: { project: Project }) {
  const navigate = useNavigate()
  const update = useUpdateProject(project.id)
  // A versão de quando a edição começou. Usar a mais nova esconderia o conflito (RN-38).
  const [initial] = useState(project)
  const back = `/projetos/${project.id}`

  if (!initial.allowed_actions.includes('edit')) return <Navigate to={back} replace />
  return (
    <>
      <title>{`Editar ${initial.name} | Gestão de Projetos`}</title>
      <h1 className="mb-8 text-xl font-semibold tracking-tight">Editar projeto</h1>
      <ProjectForm
        initial={initial}
        submitLabel="Salvar alterações"
        cancelTo={back}
        onSubmit={async (input) => {
          await update.mutateAsync({ ...input, version: initial.version })
          await navigate(back, { replace: true })
        }}
      />
    </>
  )
}
