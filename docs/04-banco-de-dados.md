# 04 · Banco de dados

## 1. Diagrama entidade-relacionamento

### MVP

```mermaid
erDiagram
    USER |o--o{ PROJECT : "lidera"
    USER ||--o{ PROJECT_MEMBER : "participa"
    PROJECT ||--o{ PROJECT_MEMBER : "tem colaboradores"
    PROJECT ||--o{ PROJECT_LINK : "referencia"
    PROJECT ||--o{ TASK : "contém"
    USER |o--o{ TASK : "é responsável"
    CATEGORY |o--o{ PROJECT : "classifica"
    CATEGORY |o--o{ IDEA : "classifica"
    USER ||--o{ IDEA : "é autor"
    IDEA |o--o| PROJECT : "origina"
    TASK |o--o{ COMMENT : "recebe"
    IDEA |o--o{ COMMENT : "recebe"
    USER ||--o{ COMMENT : "escreve"
    USER |o--o{ ACTIVITY_LOG : "executa"
    PROJECT |o--o{ ACTIVITY_LOG : "registra"
    TASK |o--o{ ACTIVITY_LOG : "registra"
    IDEA |o--o{ ACTIVITY_LOG : "registra"

    USER {
        bigint id PK
        text email UK "sem diferenciar maiúsculas"
        text full_name
        text password "hash Argon2"
        text role "admin, coordinator, member, viewer"
        boolean is_active
        int access_link_version "cancela links anteriores"
        timestamptz last_login
        timestamptz anonymized_at
        timestamptz created_at
    }
    CATEGORY {
        bigint id PK
        text name UK
        boolean is_active
    }
    PROJECT {
        bigint id PK
        text name
        text description
        text objective
        text problem
        text notes
        bigint category_id FK
        text priority "low, medium, high, critical"
        text status
        text status_reason
        timestamptz status_changed_at
        bigint leader_id FK "nulo se disponível"
        bigint source_idea_id FK,UK
        bigint created_by_id FK
        date planned_start
        date planned_end
        date baseline_end "prazo original"
        date actual_start
        date actual_end
        int version
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    PROJECT_MEMBER {
        bigint id PK
        bigint project_id FK
        bigint user_id FK
        bigint added_by_id FK
        timestamptz created_at
    }
    PROJECT_LINK {
        bigint id PK
        bigint project_id FK
        text title
        text url
        bigint created_by_id FK
        timestamptz created_at
    }
    TASK {
        bigint id PK
        bigint project_id FK
        text title
        text description
        text status "todo, in_progress, in_review, blocked, done"
        text priority
        bigint assignee_id FK
        bigint created_by_id FK
        date start_date "planejada"
        date due_date "planejada"
        timestamptz started_at "real"
        timestamptz completed_at "real"
        int version
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    IDEA {
        bigint id PK
        text title
        text description
        text problem
        text proposed_solution
        text expected_benefits
        bigint category_id FK
        text potential "low, medium, high"
        text status
        bigint author_id FK
        bigint evaluated_by_id FK
        timestamptz evaluated_at
        text decision_reason
        int version
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    COMMENT {
        bigint id PK
        bigint task_id FK "um dos dois"
        bigint idea_id FK "um dos dois"
        bigint author_id FK
        text body
        timestamptz created_at
        timestamptz edited_at
        timestamptz deleted_at
    }
    ACTIVITY_LOG {
        bigint id PK
        bigint actor_id FK "nulo se foi o sistema"
        text action "project.claimed, task.completed"
        bigint project_id FK
        bigint task_id FK
        bigint idea_id FK
        bigint target_user_id FK
        jsonb changes "valor anterior e novo"
        timestamptz created_at
    }
```

### Acréscimos da V1.1

```mermaid
erDiagram
    TASK |o--o{ TASK : "tem subtarefas"
    TASK ||--o{ TASK_COLLABORATOR : "tem colaboradores"
    USER ||--o{ TASK_COLLABORATOR : "ajuda"
    PROJECT ||--o{ MILESTONE : "tem marcos"
    USER ||--o{ NOTIFICATION : "recebe"
    ACTIVITY_LOG |o--o{ NOTIFICATION : "gera"

    TASK {
        bigint parent_id FK "um só nível"
    }
    TASK_COLLABORATOR {
        bigint task_id FK
        bigint user_id FK
    }
    MILESTONE {
        bigint id PK
        bigint project_id FK
        text title
        date due_date
        timestamptz reached_at
    }
    NOTIFICATION {
        bigint id PK
        bigint recipient_id FK
        bigint activity_id FK "nulo em avisos de prazo"
        text type
        text dedupe_key UK "evita aviso repetido"
        timestamptz read_at
        timestamptz created_at
    }
```

São tabelas novas ou colunas opcionais. Podem ser criadas depois sem alterar os dados do MVP, por isso não entram antes de terem uso.

## 2. Escolhas de modelagem

**O líder é um campo do projeto, não uma linha em `PROJECT_MEMBER`.** Uma coluna guarda um único valor, então dois líderes são impossíveis por estrutura. E, estando na mesma tabela que o status, o banco consegue garantir a relação entre os dois ("disponível não tem líder"). O custo é que "projetos em que participo" precisa consultar os dois lugares.

**Progresso e atraso não são gravados.** São calculados na consulta. Uma coluna `progress` poderia divergir das tarefas, que é justamente o que o briefing quer evitar.

**O prazo original é uma repetição intencional.** Daria para extraí-lo do histórico, mas a coluna `baseline_end` torna o indicador de pontualidade simples e confiável.

**Comentários usam uma tabela com duas referências opcionais.** O banco exige exatamente uma preenchida. A alternativa comum no Django, `GenericForeignKey`, não tem chave estrangeira de verdade e permite comentários órfãos.

**Exclusão marca `deleted_at`.** Vale para projetos, tarefas, ideias e comentários. O gerenciador padrão dos modelos já esconde os excluídos, para que nenhuma tela precise se lembrar do filtro.

**Datas de projeto são `date`; eventos são `timestamptz`.** Um prazo é um dia no calendário. Gravá-lo com hora causaria atraso indevido por diferença de fuso.

## 3. Regras garantidas pelo banco

O serviço valida primeiro e devolve mensagens claras. O banco é a última barreira, caso um erro de código deixe algo passar.

| Regra | Restrição |
|---|---|
| E-mail único sem diferenciar maiúsculas | `UNIQUE` em `email` e `CHECK` de que ele está em minúsculas |
| Disponível não tem líder | `CHECK` em `PROJECT` |
| Em execução ou concluído tem líder e início real | `CHECK` em `PROJECT` |
| Concluído tem data real de fim, e só ele | `CHECK` em `PROJECT` |
| Espera, bloqueio e cancelamento têm motivo | `CHECK` em `PROJECT` |
| Fim previsto não antecede o início | `CHECK` em `PROJECT` |
| Uma ideia gera no máximo um projeto | `UNIQUE` em `source_idea_id` |
| Ideia avaliada tem avaliador e data | `CHECK` em `IDEA` |
| Tarefa concluída tem data de conclusão | `CHECK` em `TASK` |
| Comentário tem exatamente um alvo | `CHECK` em `COMMENT` |
| Usuário com histórico não é apagado | `ON DELETE RESTRICT` |
| Fim real não antecede o início real | `CHECK` em `PROJECT` |
| Prazo da tarefa não antecede seu início | `CHECK` em `TASK` |
| Ideia rejeitada tem justificativa | `CHECK` em `IDEA` |
| Ideia aprovada tem potencial | `CHECK` em `IDEA` |
| Pessoa não se repete no mesmo projeto | `UNIQUE (project_id, user_id)` |
| Categoria não se repete, sem diferenciar maiúsculas | `UNIQUE` em `lower(name)` |
| Link de projeto só aponta para `http` ou `https` | `CHECK` em `PROJECT_LINK` |

Na fase de modelagem, para cada linha, tentei gravar um dado inválido em um PostgreSQL 16 temporário e o banco recusou. O teste usou SQL direto. As migrações do Django são a fonte oficial do esquema, e cada etapa traz as mesmas verificações como testes automatizados. Todas as linhas da tabela já têm esse teste.

Descrição e solução da ideia têm limite de 2.400 caracteres cada, porque juntas viram a descrição do projeto, que aceita 5.000. A conversão grava um só registro em `ACTIVITY_LOG`, com `idea_id` e `project_id`, e por isso aparece no histórico dos dois.

Ficam só no serviço, porque envolvem mais de uma tabela: transições de status, responsável da tarefa pertencer ao projeto, líder ativo e não Visualizador, e existir ao menos um Administrador.

## 4. Índices

O Django já indexa chaves estrangeiras. Além delas:

| Tabela | Índice | Atende |
|---|---|---|
| PROJECT | `(status, planned_end)` sem excluídos | Listagem, atrasados, disponíveis |
| PROJECT | `(leader_id, status)` sem excluídos | Meus projetos, carga |
| TASK | `(project_id, status)` sem excluídas | Kanban e progresso |
| TASK | `(assignee_id, due_date)` só abertas | Minhas atividades |
| IDEA | `(status, created_at)` sem excluídas | Central de ideias |
| ACTIVITY_LOG | `(project_id, created_at)` | Histórico do projeto |
| ACTIVITY_LOG | `(created_at)` | Atividade recente |

Outros índices só entram com evidência de consulta lenta.

A busca ignora acentos com a extensão `unaccent` do PostgreSQL, criada pela primeira migração de `projects`. O usuário do banco precisa de permissão para criá-la, o que deve ser conferido na hospedagem escolhida (Etapa 6).
