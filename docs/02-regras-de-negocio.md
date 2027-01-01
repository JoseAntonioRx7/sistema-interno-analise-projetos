# 02 · Regras de negócio

As regras marcadas com ◆ vêm de uma escolha registrada em [Decisões](06-decisoes.md).

## 1. Projetos

| Código | Regra |
|---|---|
| RN-01 | Um projeto tem no máximo **um líder** (responsável principal) e qualquer número de colaboradores. O líder não aparece também como colaborador. |
| RN-02 | Projeto **disponível** nunca tem líder. Projeto em andamento, em espera, bloqueado ou concluído sempre tem. |
| RN-03 | O status não é um campo editável. Ele muda por ações: publicar, assumir, pausar, concluir etc. |
| RN-04 | Só um pedido de assumir vence. Os demais recebem conflito (409) com o nome de quem assumiu. Quem já colabora no projeto também pode assumi-lo e, nesse caso, deixa de constar como colaborador. |
| RN-05 ◆ | Assumir tem efeito imediato, sem aprovação. O projeto passa a **Em andamento**. |
| RN-06 | O início real é gravado na primeira entrada em andamento e não muda se o projeto for devolvido e reassumido. |
| RN-07 | O líder pode devolver o projeto com justificativa. Ele volta a **Disponível**, mantendo tarefas, colaboradores e histórico. As tarefas abertas do antigo líder ficam sem responsável. Na **troca de líder**, feita por Coordenador ou Administrador, o status não muda e quem liderava também sai do projeto. |
| RN-08 | **Em espera** é uma pausa decidida pela equipe. **Bloqueado** é um impedimento externo. Ambos exigem motivo, assim como o cancelamento. |
| RN-09 ◆ | Só é possível concluir sem tarefas abertas. O líder conclui sem aprovação. Projeto sem nenhuma tarefa só pode ser concluído por Coordenador ou Administrador. |
| RN-10 | Reabrir projeto concluído ou reativar cancelado cabe a Coordenador ou Administrador, com justificativa. O reaberto precisa de líder ativo; o reativado volta a planejamento, sem líder. |
| RN-11 | Concluídos e cancelados ficam em modo leitura e continuam em consultas e relatórios. |
| RN-12 | Excluir é reservado ao Administrador, para cadastros feitos por engano. O registro sai das telas e dos indicadores, mas permanece no banco. Trabalho interrompido deve ser **cancelado**, não excluído. |
| RN-13 | Líder, colaborador e responsável por tarefa precisam estar ativos e não podem ser Visualizadores. Convite pendente conta como inativo. Quem lidera projeto em curso não pode virar Visualizador antes de passar a liderança. |

### Transições de status

```mermaid
stateDiagram-v2
    state "Em planejamento" as P
    state "Disponível" as D
    state "Em andamento" as A
    state "Em espera" as E
    state "Bloqueado" as B
    state "Concluído" as C
    state "Cancelado" as X
    [*] --> P
    P --> D: publicar
    P --> A: iniciar com líder
    D --> P: recolher
    D --> A: assumir ou designar
    A --> E: pausar
    A --> B: bloquear
    E --> A: retomar
    B --> A: desbloquear
    A --> D: devolver
    E --> D: devolver
    B --> D: devolver
    A --> C: concluir
    C --> A: reabrir
    P --> X: cancelar
    D --> X: cancelar
    A --> X: cancelar
    E --> X: cancelar
    B --> X: cancelar
    X --> P: reativar
```

Qualquer transição fora do diagrama é recusada com 409.

## 2. Prazos

| Código | Regra |
|---|---|
| RN-14 | Datas planejadas (início e fim) são informadas. Datas reais são gravadas pelo sistema. |
| RN-15 | **Atrasado** não é status: é calculado. Um projeto está atrasado se o fim previsto é anterior a hoje e ele não está concluído nem cancelado. Tarefas seguem a mesma lógica. O dia do prazo ainda conta como em dia. |
| RN-16 | Pausa e bloqueio não suspendem o prazo. Se a data não vale mais, ela deve ser reprogramada. |
| RN-17 | O **prazo original** é gravado quando o projeto começa ou, se não havia prazo, na primeira definição. Ele não muda com reprogramações. |
| RN-18 | **Prazo próximo** significa vencer entre hoje e os próximos 7 dias. |
| RN-19 | Prazo de tarefa posterior ao do projeto gera aviso, não bloqueio. |

## 3. Tarefas

| Código | Regra |
|---|---|
| RN-20 | Toda tarefa pertence a um projeto e tem no máximo um responsável, que precisa ser líder ou colaborador do projeto. |
| RN-21 | Tarefas podem mudar livremente entre os cinco status. "Em revisão" é opcional. A conclusão grava a data real; reabrir a apaga, e o histórico preserva o ocorrido. |
| RN-22 | Tarefa excluída sai do quadro e do progresso, mas permanece no banco e no histórico. |
| RN-23 | Ao remover um colaborador do projeto, suas tarefas abertas ficam sem responsável. |
| RN-24 | Em planejamento e disponível, Coordenador e Administrador podem prever tarefas. Em concluído e cancelado, ninguém altera tarefas. |
| RN-25 | Subtarefas (V1.1) têm um só nível. A tarefa principal só conclui quando todas as subtarefas estiverem concluídas. |

### Progresso

`progresso = tarefas concluídas ÷ total de tarefas`

- Contam só tarefas principais e não excluídas. Subtarefas não entram, para não contar o mesmo trabalho duas vezes.
- Sem tarefas, o progresso é **não definido** (`null` na API, "Sem tarefas" na tela), nunca 0%.
- O arredondamento é para baixo: 199 de 200 aparece como 99%.
- O valor é calculado na consulta e não fica gravado, então não há como divergir das tarefas.
- **Limitação conhecida:** todas as tarefas têm o mesmo peso. A tela mostra sempre "8 de 12 tarefas" junto do percentual.

## 4. Ideias

| Código | Regra |
|---|---|
| RN-26 | O autor edita a ideia enquanto ela for **Nova**. Depois disso, só Coordenador e Administrador, para que o texto não mude durante a avaliação. |
| RN-27 | Rejeitar exige justificativa. Uma ideia rejeitada ou aprovada pode voltar para avaliação: a decisão anterior sai da ideia e fica no histórico. |
| RN-28 | Só ideia **aprovada** pode ser convertida, e **uma única vez**. |
| RN-29 | A conversão cria o projeto, muda o status da ideia e grava o histórico em uma só transação: ou tudo acontece, ou nada. Se a ideia mudou desde que o formulário foi preenchido, a conversão é recusada (RN-38). |
| RN-30 | A ideia convertida vira registro histórico, em modo leitura, inclusive os comentários. Editar o projeto não altera a ideia, e excluí-lo não permite converter de novo. |
| RN-31 | O **potencial** (baixo, médio ou alto) é definido por quem avalia, não pelo autor, e é obrigatório para aprovar. |

```mermaid
stateDiagram-v2
    state "Nova ideia" as N
    state "Em avaliação" as V
    state "Aprovada" as A
    state "Rejeitada" as R
    state "Convertida em projeto" as C
    [*] --> N
    N --> V: avaliar
    V --> A: aprovar
    V --> R: rejeitar
    R --> V: reavaliar
    A --> V: reavaliar
    A --> C: converter
    C --> [*]
```

## 5. Usuários, histórico e notificações

| Código | Regra |
|---|---|
| RN-32 | Não há cadastro público. Contas nascem por convite do Administrador. |
| RN-33 | Usuários são desativados, nunca excluídos, para preservar a autoria. A desativação encerra o acesso imediatamente. |
| RN-34 | Desativar alguém que lidera projetos em andamento, em espera ou bloqueados exige definir novo líder ou devolver cada projeto. Tudo é gravado junto ou nada é. Tarefas abertas ficam sem responsável, e o mesmo vale para quem passa a Visualizador. |
| RN-35 | O sistema sempre mantém pelo menos um Administrador ativo. Para garantir isso, ninguém altera o próprio perfil de acesso nem desativa a própria conta. |
| RN-36 | O histórico registra quem, quando, o quê, valor anterior e valor novo. Ninguém edita ou apaga registros pela aplicação. Exceção: em mudanças de nome e e-mail, guarda só quais campos mudaram, para que o dado pessoal não sobreviva à anonimização. |
| RN-37 | A alteração e seu registro no histórico são gravados na mesma transação. |
| RN-38 | Edição sobre versão desatualizada é recusada (409), com aviso para recarregar. |
| RN-39 | (V1.1) Ninguém é notificado pela própria ação. Avisos de prazo são enviados uma vez por item e por prazo. |
| RN-40 | O link de acesso serve para o convite e para redefinir a senha. Vale 3 dias e uma única vez. Gerar outro cancela o anterior, e desativar a conta também. Numa redefinição, a senha atual vale até o link ser usado. |
| RN-41 | Cinco erros de senha para a mesma conta e a mesma origem bloqueiam a entrada por 15 minutos. Insistir não prolonga o bloqueio, e definir a senha por um novo link o encerra. |

## 6. Permissões

O acesso combina o **perfil** da pessoa e sua **relação com o projeto**. Por isso, "Líder" e "Colaborador" abaixo não são perfis: são o papel de um Integrante naquele projeto específico.

| Ação | Admin. | Coord. | Líder | Colab. | Integrante de fora | Visual. |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Ver projetos, tarefas, ideias e histórico ◆ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Criar e publicar projeto | ✅ | ✅ | — | — | — | — |
| Assumir projeto disponível | ✅ | ✅ | — | ✅ | ✅ | — |
| Designar ou trocar líder | ✅ | ✅ | — | — | — | — |
| Editar dados e prazos do projeto | ✅ | ✅ | ✅ | — | — | — |
| Gerenciar colaboradores | ✅ | ✅ | ✅ | — | — | — |
| Pausar, bloquear, retomar, concluir | ✅ | ✅ | ✅ | — | — | — |
| Devolver projeto | ✅ | ✅ | ✅ | — | — | — |
| Cancelar, reabrir, reativar | ✅ | ✅ | — | — | — | — |
| Excluir projeto | ✅ | — | — | — | — | — |
| Criar tarefa | ✅ | ✅ | ✅ | ✅ | — | — |
| Editar tarefa ou mudar seu status | ✅ | ✅ | ✅ | Se criou ou é responsável | — | — |
| Atribuir tarefa a outra pessoa | ✅ | ✅ | ✅ | — | — | — |
| Excluir tarefa | ✅ | ✅ | ✅ | — | — | — |
| Comentar em tarefa | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Cadastrar e comentar ideia | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Editar ideia | ✅ | ✅ | Se é autor e ela é nova | Se é autor e ela é nova | Se é autor e ela é nova | — |
| Avaliar e converter ideia | ✅ | ✅ | — | — | — | — |
| Excluir ideia | ✅ | — | — | — | — | — |
| Gerenciar categorias | ✅ | ✅ | — | — | — | — |
| Ver relatórios e carga da equipe | ✅ | ✅ | — | — | — | — |
| Ver a equipe | ✅ | ✅ | — | — | — | — |
| Gerenciar usuários e perfis | ✅ | — | — | — | — | — |

- Projeto disponível não tem líder, por isso a coluna Líder não se aplica a assumir.
- Quem criou uma tarefa ou é responsável por ela edita seus dados e muda o status. Sem liderar nem coordenar, só decide por si: assume a tarefa ou a deixa sem responsável, mas não a passa a outra pessoa.
- Comentários seguem o projeto: encerrado, ninguém comenta, edita ou exclui (RN-11). Os da ideia seguem a ideia (RN-30).
- Excluir ideia segue a regra dos projetos: só para registros feitos por engano (RN-12). A ideia convertida não pode ser excluída.
- A própria pessoa vê quantos projetos lidera; a carga dos outros só aparece para Coordenador e Administrador.
- Colaborador pode assumir para si uma tarefa sem responsável.
- Comentário pode ser editado pelo autor e removido pelo autor ou pelo Administrador.
- O backend decide. A API devolve, com cada projeto e tarefa, as ações permitidas para quem consulta, e a interface só exibe essas. A matriz fica em um lugar só.

## 7. Indicadores

O briefing pede filtro por período, mas nem todo número aceita período. "Projetos em andamento" é uma fotografia de agora. "Concluídos" é um evento no tempo.

- **Situação atual:** ignora o período.
- **No período:** considera a data em que o evento ocorreu. "Últimos 30 dias" inclui hoje.
- **Filtros de líder, status e prioridade:** escolhem os projetos, e tudo na tela diz respeito só a eles. Filtrar por líder mostra as tarefas dos projetos que a pessoa lidera, não as tarefas atribuídas a ela, que ficam em Minhas atividades.

| Indicador | Tipo | Cálculo |
|---|---|---|
| Totais por status | Atual | Contagem de projetos não excluídos |
| Aguardando responsável | Atual | Projetos em **Disponível** |
| Projetos e tarefas atrasados | Atual | RN-15 |
| Tarefas pendentes | Atual | Não concluídas, em projetos não encerrados |
| Tarefas concluídas | Período | Conclusão dentro do período |
| Atenção necessária | Atual | Em ordem de urgência: prazo vencido, bloqueado, **Disponível** com prioridade crítica, prazo próximo (RN-18). Um projeto com vários motivos aparece uma vez, com todos eles |
| Atividade recente | Atual | Últimos registros do histórico de projetos, tarefas e ideias. Ficam de fora contas, categorias e o que foi excluído |
| Taxa de conclusão | Período | Concluídos ÷ (concluídos + cancelados) no período |
| Entrega no prazo | Período | Concluídos até o **prazo original** ÷ concluídos que tinham prazo original |
| Tempo de conclusão | Período | Mediana e média de dias corridos entre início e fim reais; inclui pausas |
| Carga por integrante | Atual | Tarefas abertas e projetos ativos liderados |
| Evolução | Período | Projetos em cada status ao fim de cada semana, a partir do histórico |

O dashboard mostra totais, atenção, ritmo, prazos, o que foi concluído e a entrega no prazo. Taxa e tempo de conclusão, carga e evolução entram com os relatórios (V1.1).

Todo percentual exibe a contagem ("3 de 4"). Se o denominador for zero, aparece "Sem dados no período".
