# 03 · Arquitetura

## 1. Visão geral

Um monólito modular: uma API Django, uma interface React e um PostgreSQL, servidos no mesmo domínio.

```mermaid
flowchart LR
    U[Navegador] -->|HTTPS| P[Caddy]
    P -->|arquivos estáticos| W[Interface React]
    P -->|/api| D[Django]
    D --> B[(PostgreSQL)]
    C[Agendador] -->|comandos diários| D
    B -->|cópia diária cifrada| S[(Armazenamento externo)]
```

Microsserviços, filas e cache distribuído resolveriam problemas de escala que uma ferramenta interna não tem, e cobrariam em operação e depuração. A separação em módulos permite extrair partes depois, se um dia for preciso.

## 2. Tecnologias

### Backend: Django, não FastAPI

| Critério | Django | FastAPI |
|---|---|---|
| Usuários, sessão, hash de senha, CSRF | Inclusos | Montados com várias bibliotecas |
| ORM e migrações | Inclusos | SQLAlchemy e Alembic à parte |
| Transações e travas | `atomic()` e `select_for_update()` | Disponíveis via SQLAlchemy |
| Alto volume assíncrono, streaming | Não é o ponto forte | Ponto forte |

O sistema é composto de cadastros relacionais, permissões e transações, exatamente o que o Django já entrega pronto. A vantagem do FastAPI não seria aproveitada. Se surgir um serviço de IA no futuro, ele pode ser em FastAPI, ao lado deste.

**Django 5.2 LTS, não 6.1.** Pelo calendário oficial, o 5.2 recebe correções de segurança até abril de 2028 e o 6.1 até dezembro de 2027. A próxima LTS, 6.2, está prevista para abril de 2027 e será o caminho natural de atualização.

### Frontend: React

A alternativa mais simples seria Django com templates e HTMX, com um projeto só. Seria a minha escolha para um sistema só de formulários. React se justifica aqui por Kanban com atualização otimista, filtros combinados, painel lateral de tarefa, calendário e gráficos. O custo é manter dois projetos e um contrato de API entre eles.

Next.js foi descartado: tudo fica atrás de login, não há SEO, e ele acrescentaria um segundo servidor em produção.

### Lista completa

| Peça | Versão | Para quê |
|---|---|---|
| Python | 3.13 | Linguagem do backend |
| Django | 5.2 LTS | Base do backend |
| Django REST Framework | 3.18 | API e validação |
| drf-spectacular | 0.30 | Gera o contrato OpenAPI |
| django-axes | 9.1 | Bloqueio de tentativas de login, compartilhado entre processos |
| argon2-cffi | 25.1 | Hash de senha |
| django-environ | 0.14 | Configuração por variáveis de ambiente |
| PostgreSQL | 17 | Banco de dados |
| React e React Router | 19 e 8 | Interface e rotas |
| TypeScript | **5.9** | Tipagem |
| Vite | 8 | Desenvolvimento e build |
| TanStack Query | 5 | Dados do servidor: cache, recarga e atualização otimista |
| React Hook Form | 7 | Formulários |
| Tailwind CSS e Radix UI | 4 e 1 | Tokens visuais e componentes acessíveis sem estilo pronto |
| Lucide | 1 | Ícones |
| dnd-kit (`@dnd-kit/core`) | 6 | Arrastar no Kanban |
| openapi-typescript e openapi-fetch | 7 e 0.17 | Tipos do frontend gerados a partir da API |
| Recharts | 3 | Gráficos (só na V1.1) |
| pytest, Vitest, Playwright | — | Testes |

**TypeScript fica em 5.9 de propósito.** A versão atual é a 7, mas `openapi-typescript` 7.13 exige 5.x e `typescript-eslint` 8.79 aceita só versões abaixo da 6.1. Cada biblioteca só entra no projeto na etapa que a usa. Recharts, por exemplo, ainda não está instalado.

**dnd-kit fica no `@dnd-kit/core` 6.** O sucessor, `@dnd-kit/react`, ainda está na versão 0.5. O pacote só carrega com o quadro, e o arraste é um atalho: tudo o que ele faz também está no menu "Mover para", que funciona por teclado.

Não haverá Redux: quase todo o estado vem do servidor, e o TanStack Query já cuida disso.

## 3. Organização do backend

```mermaid
flowchart TD
    V[api: recebe, valida e responde] --> P[policies: pode fazer?]
    V --> S[services: altera dados]
    V --> Q[selectors: consulta dados]
    S --> P
    S --> M[(models)]
    Q --> M
    S --> L[activity: histórico]
```

- **services** concentram toda escrita: abrem a transação, conferem a permissão e a regra, gravam e registram o histórico. É a única porta de alteração, seja pela API, por comando ou por teste.
- **selectors** concentram consultas, cálculo de progresso e atraso.
- **policies** respondem "esta pessoa pode fazer isto neste objeto?".
- Histórico por chamada explícita, não por *signals*: signals escondem o fluxo e não sabem quem fez a ação nem o motivo.
- Sem camada de repositórios: o ORM do Django já cumpre esse papel.

O painel `/admin` do Django não será exposto em produção, porque gravaria direto no banco sem passar pelas regras.

### Assumir um projeto sem conflito

```python
@transaction.atomic
def claim_project(*, actor: User, project_id: int) -> Project:
    # Trava o projeto e só então confere permissão e status. Fora de Disponível, vira 409.
    project = _lock_project(actor, project_id, ProjectAction.CLAIM)
    ...
    return _begin(actor, project, leader, Action.PROJECT_CLAIMED)
```

A trava faz os pedidos simultâneos entrarem em fila. O segundo só lê o registro depois que o primeiro gravou e então encontra o projeto ocupado.

Esse comportamento foi simulado em PostgreSQL 16, com 50 conexões disputando o mesmo projeto em 40 rodadas:

| Abordagem | Pessoas que "conseguiram" assumir por rodada |
|---|---|
| Com `SELECT ... FOR UPDATE` | Sempre 1 |
| Ler o status e depois gravar, sem trava | De 10 a 50 |

A simulação usou SQL direto. Hoje o cenário é um teste automatizado da API, com 50 pessoas e 50 conexões. Retirando a trava de propósito, 10 pessoas assumiram o mesmo projeto e o teste falhou, como deveria.

### Ordem das travas

Algumas ações travam o projeto e a conta de quem vai liderar. A ordem é sempre **projeto, depois conta**. Se uma desativação travasse a conta primeiro e uma troca de líder travasse o projeto primeiro, cada uma esperaria pela outra, e o banco cancelaria uma delas com erro. Um teste repete essa disputa e falha se a ordem for invertida.

Toda alteração em tarefa ou comentário também trava primeiro o **projeto**. Isso impede que alguém crie ou reabra uma tarefa enquanto o projeto é concluído. O custo é que duas alterações no mesmo projeto passam uma de cada vez, o que não pesa com equipes deste tamanho. Sem essa trava, o teste mostrou um projeto concluído com tarefa aberta e três pessoas assumindo a mesma tarefa.

### Atualização da tela

Ao mover uma tarefa, o cartão muda de coluna antes da resposta do servidor e volta se houver recusa. O quadro se atualiza a cada 30 segundos e ao voltar para a janela. Não há WebSocket: para uma equipe pequena, o ganho não compensa mais um serviço para operar.

### Dashboard

O módulo `dashboard` só lê. Uma consulta traz os projetos abertos, e dela saem os totais, a atenção e o ritmo: como a origem é a mesma, um bloco não contradiz o outro. São sempre 8 consultas, qualquer que seja o volume. Cada lista devolve até 20 itens e a contagem completa.

Não há cache. Ele esconderia uma mudança recente, e o tempo medido não o justifica.

### Desempenho com o volume previsto

Medido no backend com 500 projetos, 10 mil tarefas e 20 mil comentários de teste, 30 leituras por rota. As ideias foram medidas à parte, com 5 mil ideias e 20 mil comentários, e o dashboard com 50 mil registros no histórico. A meta é p95 abaixo de 500 ms.

| Leitura | p95 |
|---|---|
| Lista de projetos, com progresso | 30 ms |
| Tarefas de um projeto | 16 ms |
| Minhas atividades | 32 ms |
| Uma tarefa, com comentários | 16 ms |
| Lista de ideias, e com busca | 16 ms, 34 ms |
| Uma ideia, com 104 comentários | 15 ms |
| Dashboard, sem filtro | 106 ms |

A medição não inclui rede nem navegador e foi feita com uma pessoa por vez.

## 4. API

REST em `/api/v1/`, JSON, paginada (exceto `/users`, `/people` e `/categories`, que cabem em uma página, e as listas de tarefas, que a tela precisa inteiras para contar e agrupar). Ações de negócio têm rota própria em vez de um `PATCH` no status, o que mantém permissão, validação e histórico de cada ação separados.

| Recurso | Rotas principais |
|---|---|
| Sessão | `POST /auth/login`, `/auth/logout`, `/auth/check-link`, `/auth/set-password`, `/auth/change-password`; `GET /auth/me` |
| Usuários | `GET, POST /users`, `PUT /users/{id}`, `POST /users/{id}/access-link`, `/deactivate`, `/reactivate`; `GET /users/{id}/open-work` (projetos e tarefas que ficam para trás ao desativar) |
| Projetos | `GET, POST /projects`, `GET, PUT, DELETE /projects/{id}` |
| Ações do projeto | `POST /projects/{id}/` + `publish`, `withdraw`, `start`, `claim`, `assign-leader`, `release`, `hold`, `block`, `resume`, `complete`, `reopen`, `cancel`, `reactivate` |
| Partes do projeto | `/projects/{id}/members`, `/links`, `/tasks`, `/activity` |
| Pessoas | `GET /people`: nome de quem pode liderar ou colaborar, aberta a todos os perfis; a carga de cada um só vai para quem pode vê-la |
| Tarefas | `GET /tasks` (minhas atividades), `GET, PUT, DELETE /tasks/{id}`, `POST /tasks/{id}/move`, `/take`, `/comments`; `PUT, DELETE /tasks/{id}/comments/{id}`; `GET /tasks/{id}/activity` |
| Ideias | `GET, POST /ideas`, `GET, PUT, DELETE /ideas/{id}`, `POST /ideas/{id}/` + `evaluate`, `approve`, `reject`, `convert`, `comments`; `PUT, DELETE /ideas/{id}/comments/{id}`; `GET /ideas/{id}/activity` |
| Apoio | `/categories`, `GET /dashboard`, `GET /health` |
| V1.1 | `/notifications`, `/calendar`, `/reports/*`, `/projects/{id}/milestones` |

Formato único de erro:

```json
{
  "code": "project_already_claimed",
  "message": "Este projeto acabou de ser assumido por outra pessoa.",
  "fields": {}
}
```

| Código | Uso |
|---|---|
| 400 | Dados inválidos, com detalhe por campo |
| 401 / 403 | Não autenticado / sem permissão |
| 404 | Não existe |
| 409 | Conflito: já assumido, transição inválida ou versão desatualizada |
| 429 | Tentativas demais |

Edições de projeto, tarefa e ideia enviam a `version` lida, e a conversão envia a da ideia que preencheu o formulário. Se outra pessoa salvou antes, a resposta é 409 em vez de sobrescrever.

O MVP não usa WebSocket. O quadro recarrega ao voltar o foco para a janela e em intervalo regular, o que basta para uma equipe interna.

## 5. Segurança

| Tema | Medida |
|---|---|
| Sessão | Cookie `HttpOnly`, `Secure`, `SameSite=Lax`, com proteção CSRF. Sem token em `localStorage`, onde um script malicioso poderia lê-lo |
| Duração | A sessão dura 7 dias. Trocar a senha encerra as sessões nos outros aparelhos |
| Revogação | Perfil e situação do usuário são lidos do banco a cada requisição; desativar tem efeito imediato |
| Senhas | Argon2, mínimo de 12 caracteres, recusa de senhas comuns |
| Convite e redefinição | Link assinado, de uso único e com validade (RN-40). O código vai depois do `#`, parte do endereço que o navegador não envia ao servidor, então não aparece em logs |
| Força bruta | Bloqueio temporário por conta e origem (RN-41); mesma mensagem para usuário inexistente, conta desativada e senha errada. **Limite conhecido:** quem dispõe de muitos endereços IP tem 5 tentativas em cada um. O bloqueio só por conta resolveria isso, mas permitiria a qualquer pessoa travar a conta de outra |
| Autorização | Verificada no serviço; um teste percorre a matriz de permissões inteira |
| Injeção e XSS | ORM parametrizado, texto puro em comentários e descrições, links só `http` e `https`, política CSP |
| Segredos | Apenas em variáveis de ambiente. O repositório tem só `.env.example`, e a aplicação não inicia em produção se faltar algum |
| Dependências | Versões travadas e verificação de vulnerabilidades na integração contínua |
| Logs | Estruturados, com identificador da requisição, sem senha, token ou conteúdo de comentários |

### LGPD

- **Dados pessoais coletados:** nome, e-mail corporativo, perfil e registros de atividade. Sem CPF, telefone ou endereço.
- **Tentativas de login com erro:** guardam e-mail, IP e navegador, sem a senha, para o bloqueio funcionar. Entradas bem-sucedidas não guardam IP.
- **Transparência:** a equipe deve saber que suas ações ficam registradas e para que isso serve.
- **Saída da empresa:** a conta é desativada e, quando cabível, nome e e-mail são anonimizados, preservando o histórico.
- **Pendência da empresa:** definir o prazo de retenção e quem responde pelos dados. É uma decisão jurídica, não técnica.

## 6. Infraestrutura

- **Desenvolvimento:** Docker Compose só para o PostgreSQL; backend e frontend rodam direto na máquina, com recarga rápida.
- **Produção:** Compose com Caddy (HTTPS automático), Django com Gunicorn e PostgreSQL sem porta pública. A hospedagem depende da decisão D7.
- **Configuração:** `settings/base.py`, `dev.py`, `test.py` e `prod.py`.
- **Rotinas:** comandos do Django disparados por agendador. Celery e Redis só entram se houver trabalho demorado iniciado pelo usuário.
- **Integração contínua:** lint, tipos, testes, migração pendente e contrato da API desatualizado barram a entrega.
- **Backup:** `pg_dump` diário, cifrado, em provedor diferente do servidor. Proposta de retenção: 7 diários, 4 semanais e 6 mensais, com **teste de restauração mensal**.

## 7. Estrutura de diretórios

Esta é a estrutura de destino. As pastas são criadas quando passam a ter conteúdo.

```text
sistema-interno-analise-projetos/
├── backend/
│   ├── config/
│   │   ├── settings/          # base, dev, test, prod
│   │   ├── urls.py
│   │   └── wsgi.py
│   ├── apps/
│   │   ├── core/              # erros, paginação, base dos modelos
│   │   ├── accounts/          # usuários, convite, sessão
│   │   ├── projects/          # projetos, membros, links, categorias
│   │   ├── tasks/
│   │   ├── ideas/
│   │   ├── comments/
│   │   ├── activity/          # histórico
│   │   ├── dashboard/         # somente leitura
│   │   ├── notifications/     # V1.1
│   │   └── reports/           # V1.1
│   ├── tests/                 # testes que cruzam módulos: permissões, concorrência
│   ├── openapi.json           # contrato gerado, base dos tipos do frontend
│   ├── manage.py
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── app/               # rotas, provedores, layout
│   │   ├── features/          # dashboard, projects, tasks, ideas, activity, team, auth…
│   │   ├── components/ui/     # componentes reutilizáveis
│   │   ├── lib/api/           # cliente e tipos gerados
│   │   └── styles/            # tokens visuais
│   ├── e2e/
│   └── package.json
├── infra/                     # Dockerfiles, Compose de produção, Caddy, backup
├── docs/
├── .github/workflows/
├── compose.yaml               # PostgreSQL de desenvolvimento
└── .env.example
```

Cada módulo do backend contém, conforme a necessidade, `models.py`, `services.py`, `selectors.py`, `policies.py`, `api/` e `tests/`. `ideas` importa `projects`, porque usa as categorias e cria o projeto na conversão. O contrário não acontece: em `projects`, a ideia de origem é só uma chave estrangeira. `comments` guarda as regras comuns do comentário e não conhece as de tarefas nem as de ideias; cada uma trava o próprio registro, confere quem pode comentar e grava o histórico.
