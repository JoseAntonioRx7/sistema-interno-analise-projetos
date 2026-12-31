import { POTENTIALS, type Potential } from '@/features/ideas/labels'
import { PRIORITIES, type Priority } from '@/features/projects/labels'
import { TASK_STATUSES, type TaskStatus } from '@/features/tasks/labels'
import { formatDate, plural } from '@/lib/format'

import type { Activity } from './api'

const SHORT_FIELDS: Record<string, string> = {
  name: 'Nome',
  title: 'Título',
  category: 'Categoria',
  priority: 'Prioridade',
  planned_start: 'Início previsto',
  planned_end: 'Prazo',
  start_date: 'Início previsto',
  due_date: 'Prazo',
  potential: 'Potencial',
}
const LONG_FIELDS: Record<string, string> = {
  objective: 'Objetivo',
  problem: 'Problema',
  description: 'Descrição',
  notes: 'Observações',
  proposed_solution: 'Solução proposta',
  expected_benefits: 'Benefícios esperados',
}

const DATES = ['planned_start', 'planned_end', 'start_date', 'due_date']

function show(field: string, value: unknown): string {
  if (value === null || value === '') return 'vazio'
  if (field === 'priority') return PRIORITIES[value as Priority]
  if (field === 'potential') return POTENTIALS[value as Potential].toLowerCase()
  if (DATES.includes(field)) return formatDate(String(value))
  return String(value)
}

/** O que a pessoa fez, para completar a frase que começa com o nome dela. */
export function describe({
  action,
  actor,
  target_user,
  previous_person,
  task,
  idea,
  changes,
}: Activity): string {
  const person = target_user?.full_name ?? 'alguém'
  const previous = previous_person?.full_name ?? 'alguém'
  const title = `“${(task ?? idea)?.title ?? ''}”`
  const own = actor?.id === target_user?.id
  // Projetos também guardam mudanças de status, com outros nomes.
  const [, status] = (action === 'task.moved' ? (changes.status ?? []) : []) as TaskStatus[]
  const link = (changes.link as { title?: string } | undefined)?.title ?? ''
  const sentences: Partial<Record<Activity['action'], string>> = {
    'project.created': 'criou o projeto',
    'project.updated': 'editou o projeto',
    'project.published': 'publicou o projeto',
    'project.withdrawn': 'voltou o projeto para planejamento',
    'project.started': `iniciou o projeto com ${person} na liderança`,
    'project.claimed': 'assumiu o projeto',
    'project.assigned': `designou ${person} para liderar o projeto`,
    'project.leader_changed': `passou a liderança de ${previous} para ${person}`,
    'project.released': own ? 'devolveu o projeto' : `devolveu o projeto, que estava com ${person}`,
    'project.held': 'colocou o projeto em espera',
    'project.blocked': 'marcou o projeto como bloqueado',
    'project.resumed': 'retomou o projeto',
    'project.completed': 'concluiu o projeto',
    'project.reopened': `reabriu o projeto com ${person} na liderança`,
    'project.cancelled': 'cancelou o projeto',
    'project.reactivated': 'reativou o projeto',
    'project.member_added': `adicionou ${person} como colaborador`,
    'project.member_removed': `removeu ${person} dos colaboradores`,
    'project.link_added': `adicionou o link “${link}”`,
    'project.link_removed': `removeu o link “${link}”`,
    'task.created':
      target_user && !own ? `criou a tarefa ${title} para ${person}` : `criou a tarefa ${title}`,
    'task.updated': `editou a tarefa ${title}`,
    'task.taken': `assumiu a tarefa ${title}`,
    'task.moved': `moveu ${title} para ${status ? TASK_STATUSES[status].label : 'outro status'}`,
    'task.completed': `concluiu a tarefa ${title}`,
    'task.reopened': `reabriu a tarefa ${title}`,
    'task.deleted': `excluiu a tarefa ${title}`,
    'task.unassigned': `deixou sem responsável ${plural(Number(changes.count), 'tarefa', 'tarefas')} de ${person}`,
    'task.commented': `comentou em ${title}`,
    'task.comment_edited': `editou um comentário em ${title}`,
    'task.comment_deleted': own
      ? `excluiu um comentário em ${title}`
      : `excluiu um comentário de ${person} em ${title}`,
    'idea.created': `registrou a ideia ${title}`,
    'idea.updated': `editou a ideia ${title}`,
    'idea.evaluation_started': `colocou a ideia ${title} em avaliação`,
    'idea.approved': `aprovou a ideia ${title}`,
    'idea.rejected': `rejeitou a ideia ${title}`,
    'idea.converted': `converteu a ideia ${title} em projeto`,
    'idea.deleted': `excluiu a ideia ${title}`,
    'idea.commented': `comentou na ideia ${title}`,
    'idea.comment_edited': `editou um comentário na ideia ${title}`,
    'idea.comment_deleted': own
      ? `excluiu um comentário na ideia ${title}`
      : `excluiu um comentário de ${person} na ideia ${title}`,
  }
  return sentences[action] ?? 'fez uma alteração'
}

/** Motivo informado e valores de antes e depois. Textos longos só dizem que mudaram. */
export function details({ changes, target_user, previous_person, idea }: Activity): string[] {
  const lines = typeof changes.reason === 'string' ? [changes.reason] : []
  if (changes.assignee) {
    const [before, after] = [previous_person, target_user].map((p) => p?.full_name ?? 'ninguém')
    lines.push(`Responsável: de ${before} para ${after}`)
  }
  for (const [field, change] of Object.entries(changes)) {
    if (field in LONG_FIELDS) lines.push(`${LONG_FIELDS[field]}: texto alterado`)
    if (field in SHORT_FIELDS && Array.isArray(change)) {
      const [before, after] = change as unknown[]
      // Nos formulários, a tarefa tem título e a ideia tem nome.
      const label = idea && field === 'title' ? 'Nome' : SHORT_FIELDS[field]
      lines.push(`${label}: de ${show(field, before)} para ${show(field, after)}`)
    }
  }
  return lines
}
