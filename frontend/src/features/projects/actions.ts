import type { Project, Transition } from './api'

type TransitionCopy = {
  label: string
  /** O que aparece depois: "Portal: projeto publicado." */
  done: string
  /** Sem diálogo, a ação roda no clique. Só para o que se desfaz com outro clique. */
  dialog?: { title: string; text: string; reason?: string; leader?: boolean }
  danger?: boolean
}

const CHANGE_LEADER: TransitionCopy = {
  label: 'Trocar líder',
  done: 'Líder trocado.',
  dialog: {
    title: 'Trocar líder',
    text: 'A troca vale agora. Quem lidera hoje sai do projeto, e suas tarefas abertas ficam sem responsável. Se for continuar ajudando, adicione a pessoa como colaboradora.',
    leader: true,
  },
}

const TRANSITIONS: Record<Transition, TransitionCopy> = {
  publish: { label: 'Publicar projeto', done: 'Projeto publicado.' },
  withdraw: { label: 'Voltar para planejamento', done: 'Projeto de volta ao planejamento.' },
  resume: { label: 'Retomar projeto', done: 'Projeto retomado.' },
  start: {
    label: 'Iniciar com líder',
    done: 'Projeto iniciado.',
    dialog: {
      title: 'Iniciar com líder',
      text: 'O projeto passa para “Em andamento” hoje, sem ficar disponível para a equipe.',
      leader: true,
    },
  },
  claim: { label: 'Assumir projeto', done: 'Você assumiu o projeto.' }, // diálogo próprio
  assign_leader: {
    label: 'Designar líder',
    done: 'Líder designado. O projeto está em andamento.',
    dialog: {
      title: 'Designar líder',
      text: 'O projeto sai de Disponíveis e passa para “Em andamento” hoje.',
      leader: true,
    },
  },
  release: {
    label: 'Devolver projeto',
    done: 'Projeto devolvido. Ele voltou para Disponíveis.',
    dialog: {
      title: 'Devolver projeto',
      text: 'Ele volta para Disponíveis, sem líder. Tarefas, colaboradores e histórico permanecem, e as tarefas abertas de quem lidera ficam sem responsável.',
      reason: 'Justificativa',
    },
  },
  hold: {
    label: 'Colocar em espera',
    done: 'Projeto em espera.',
    dialog: {
      title: 'Colocar em espera',
      text: 'Para uma pausa decidida pela equipe. O prazo continua contando.',
      reason: 'Motivo',
    },
  },
  block: {
    label: 'Marcar como bloqueado',
    done: 'Projeto bloqueado.',
    dialog: {
      title: 'Marcar como bloqueado',
      text: 'Para um impedimento externo. O prazo continua contando.',
      reason: 'O que está impedindo',
    },
  },
  complete: {
    label: 'Concluir projeto',
    done: 'Projeto concluído.',
    dialog: {
      title: 'Concluir projeto?',
      text: 'Ele passa a ser só para consulta. A coordenação pode reabri-lo depois.',
    },
  },
  reopen: {
    label: 'Reabrir projeto',
    done: 'Projeto reaberto.',
    dialog: {
      title: 'Reabrir projeto',
      text: 'Ele volta para “Em andamento”. Confirme quem lidera daqui em diante.',
      reason: 'Justificativa',
      leader: true,
    },
  },
  reactivate: {
    label: 'Reativar projeto',
    done: 'Projeto reativado, em planejamento.',
    dialog: {
      title: 'Reativar projeto',
      text: 'Ele volta para o planejamento, sem líder.',
      reason: 'Justificativa',
    },
  },
  cancel: {
    label: 'Cancelar projeto',
    done: 'Projeto cancelado.',
    danger: true,
    dialog: {
      title: 'Cancelar projeto?',
      text: 'Ele passa a ser só para consulta. O histórico é mantido, e a coordenação pode reativá-lo.',
      reason: 'Motivo',
    },
  },
}

/** Designar e trocar são a mesma ação no servidor; o que muda é a situação do projeto. */
export function copyOf(action: Transition, project: Pick<Project, 'leader'>): TransitionCopy {
  return action === 'assign_leader' && project.leader ? CHANGE_LEADER : TRANSITIONS[action]
}

export const isTransition = (action: string): action is Transition =>
  Object.hasOwn(TRANSITIONS, action)
