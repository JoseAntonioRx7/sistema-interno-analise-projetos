# 01 · Produto

## 1. Visão

### Problema

Sem uma fonte única, a equipe não responde com segurança a quatro perguntas: o que está sendo feito, por quem, o que está atrasado e o que está livre para começar.

### Proposta

Um sistema interno que acompanha o trabalho do início ao fim:

```mermaid
flowchart LR
    A[Ideia] -->|avaliação| B[Projeto]
    B -->|publicação| C[Disponível]
    C -->|alguém assume| D[Em andamento]
    D -->|tarefas| E[Concluído]
    E --> F[Indicadores]
```

### Princípios

1. **O estado vem do trabalho, não de digitação.** Progresso, atraso e datas reais são calculados ou registrados pelo sistema.
2. **Nada relevante some.** Projetos concluídos e cancelados continuam consultáveis, com histórico.
3. **Primeiro o que exige ação.** A tela inicial mostra pendências antes de totais.
4. **Todo número tem definição.** Cada indicador informa sua fórmula e o tamanho da amostra.

### Requisitos não funcionais

As metas abaixo são propostas, ainda não medidas.

| Tema | Meta |
|---|---|
| Desempenho | Listagens e dashboard com p95 abaixo de 500 ms no servidor, com 500 projetos e 10 mil tarefas |
| Disponibilidade | Perda máxima de 24 h de dados e recuperação em até 4 h |
| Acessibilidade | WCAG 2.2 AA; todo o Kanban utilizável sem arrastar |
| Responsividade | Uso completo a partir de 1024 px; funcional a partir de 375 px |
| Navegadores | Duas últimas versões de Chrome, Edge, Firefox e Safari |
| Idioma e fuso | Português do Brasil; "hoje" calculado em `America/Sao_Paulo` |

## 2. Módulos e funcionalidades

**MVP** entra na primeira versão utilizável. **V1.1** completa o briefing. **Futuro** depende de demanda real.

| Módulo | MVP | V1.1 | Futuro |
|---|---|---|---|
| **Acesso e equipe** | Login, convite por link, redefinição de senha, 4 perfis, desativação | E-mail automático de convite | Login Google/Microsoft, segundo fator |
| **Projetos** | Cadastro, página individual, transições de status, líder e colaboradores, links, filtros, histórico | Marcos, entrada voluntária em projetos de equipe | Upload de arquivos, modelos de projeto |
| **Projetos disponíveis** | Listagem, assumir, devolver | Sugestão por carga de trabalho | — |
| **Tarefas** | Criar, editar, excluir, responsável, prazo, comentários, Kanban, lista, histórico | Subtarefas, colaboradores por tarefa | Dependências, tarefas recorrentes, ordem manual no Kanban |
| **Ideias** | Cadastro, avaliação, comentários, conversão em projeto | — | Votação |
| **Dashboard** | Indicadores, atenção necessária, prazos próximos, atividade recente, filtros | — | Painel personalizável |
| **Calendário** | — | Mês, semana, linha do tempo | Sincronização com Google Calendar |
| **Notificações** | — | Central interna com lidas e não lidas, prazos e atrasos | E-mail, resumo diário |
| **Relatórios** | — | Indicadores e gráficos com filtros, exportação CSV | Relatórios agendados |
| **Conta e categorias** | Categorias, perfil próprio | Preferências de notificação | — |

## 3. Navegação

| Item | Conteúdo | Quem vê |
|---|---|---|
| Dashboard | Situação geral | Todos |
| Projetos | Abas **Todos**, **Disponíveis** e **Meus** | Todos |
| Minhas atividades | Tarefas da pessoa em todos os projetos, por prazo | Todos, exceto Visualizador |
| Ideias | Lista por status, avaliação, conversão | Todos |
| Calendário | V1.1 | Todos |
| Relatórios | V1.1 | Administrador e Coordenador |
| Equipe | Pessoas, perfil de acesso e carga atual | Administrador e Coordenador |
| Categorias | Criar, renomear e desativar | Administrador e Coordenador |
| Minha conta | Perfil próprio e senha | Todos |

Itens de V1.1 só aparecem no menu quando existirem. Não haverá páginas "em breve".

A página do projeto tem três abas: **Visão geral**, **Tarefas** (Kanban ou lista) e **Histórico**. Criar e editar tarefa abre um painel lateral, para não perder o contexto do quadro.

## 4. Fluxos principais

### 4.1 Integrante assume um projeto

```mermaid
sequenceDiagram
    actor I as Integrante
    participant S as Sistema
    participant B as Banco
    I->>S: Abre Projetos, aba Disponíveis
    I->>S: Lê objetivo, prazo e tarefas já previstas
    I->>S: Confirma "Assumir projeto"
    S->>B: Trava o registro e confere o status
    alt Ainda disponível
        B-->>S: Disponível
        S->>B: Define líder, início real e histórico
        S-->>I: Abre o projeto na aba Tarefas
    else Outra pessoa assumiu antes
        B-->>S: Já tem líder
        S-->>I: Informa quem assumiu e mostra os demais disponíveis
    end
```

### 4.2 Líder conduz o projeto

1. Cria tarefas, define responsáveis e prazos e adiciona colaboradores.
2. Acompanha o Kanban. O progresso se atualiza a cada tarefa concluída.
3. Se houver impedimento, marca como **Bloqueado** ou **Em espera** e informa o motivo.
4. Se não puder continuar, **devolve** o projeto com justificativa. O trabalho feito permanece.
5. Com todas as tarefas concluídas, encerra o projeto.

### 4.3 Coordenador organiza a demanda

1. Cadastra o projeto em planejamento e, se quiser, já prevê tarefas.
2. **Publica** para que alguém assuma ou **designa** um líder diretamente.
3. Acompanha no dashboard o que está atrasado, bloqueado ou parado sem líder.
4. Redistribui responsáveis olhando a carga de cada pessoa.

### 4.4 Ideia vira projeto

1. Integrante registra a ideia. Só nome, descrição e problema são obrigatórios, para não desestimular o registro.
2. Coordenador coloca em avaliação, comenta e aprova ou rejeita com justificativa.
3. Na ideia aprovada, "Converter em projeto" abre o formulário já preenchido para revisão.
4. O projeto nasce em planejamento, com vínculo visível nos dois sentidos.

| Campo da ideia | Preenche no projeto |
|---|---|
| Nome | Nome |
| Descrição e solução proposta | Descrição |
| Problema identificado | Problema |
| Benefícios esperados | Objetivo |
| Categoria | Categoria |

### 4.5 Administrador gerencia acessos

1. Cadastra nome, e-mail e perfil. O sistema gera um link de convite de uso único.
2. A pessoa define a própria senha pelo link. O administrador nunca conhece a senha.
3. No desligamento, o sistema lista projetos e tarefas em aberto da pessoa, exige a redistribuição dos projetos e encerra o acesso na hora.

### 4.6 Visualizador consulta

Navega por projetos, ideias e dashboard sem ver ações de edição. Se tentar uma alteração direto pela API, recebe erro 403.

## 5. Escopo do MVP

O briefing coloca ideias e histórico na Fase 5, mas também na lista do MVP (seção 11). Vale a seção 11: os dois entram no MVP. O histórico, em particular, não pode ficar para depois, porque os relatórios de evolução dependem de registros desde o primeiro dia.

O MVP está pronto quando uma equipe real consegue:

1. Entrar com contas criadas por convite.
2. Cadastrar, publicar, assumir, devolver, pausar, concluir e cancelar projetos.
3. Definir líder e colaboradores.
4. Trabalhar tarefas em Kanban e lista, com comentários.
5. Ver progresso e atraso calculados pelo sistema.
6. Registrar, avaliar e converter ideias.
7. Consultar o dashboard e o histórico de alterações.
8. Operar em produção com HTTPS e com a restauração do backup testada.

## 6. Melhorias propostas

Pontos que o briefing não menciona e que afetam o uso real:

| Ponto | Por que importa | Tratamento |
|---|---|---|
| Devolver um projeto | Sem isso, um líder sem tempo mantém o projeto preso | MVP |
| Pessoa que sai da empresa | Projetos e tarefas ficariam órfãos | MVP |
| Prazo original guardado | Adiar o prazo faria todo projeto parecer "no prazo" | MVP |
| Motivo em bloqueio, espera e cancelamento | Sem motivo, o relatório mostra o atraso mas não o gargalo | MVP |
| Edição simultânea | A segunda pessoa a salvar apagaria a alteração da primeira | MVP |
| Oito contadores no topo do dashboard | Contraria o pedido de tela limpa e não indica o que fazer | Uma faixa compacta de totais e destaque para "Atenção necessária" |
| Kanban só com arrastar | Ruim no celular e inacessível por teclado | Menu "Mover para" em cada cartão |
| Relatório por integrante | Pode virar ranking e estimular tarefas artificiais | Mostrar carga e gargalos, sem classificação de pessoas |
