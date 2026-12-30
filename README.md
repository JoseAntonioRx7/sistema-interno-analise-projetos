# Sistema Interno de Gestão e Análise de Projetos

Plataforma interna para a equipe organizar ideias, assumir projetos, executar tarefas e acompanhar prazos e resultados.

**Situação atual:** Etapa 0 (fundação) concluída. O sistema sobe, conecta ao banco e tem o modelo de usuário, mas ainda não tem login nem telas de trabalho. A próxima é a [Etapa 1, Acesso](docs/05-plano-e-riscos.md#1-etapas).

## Rodar na sua máquina

Você precisa de [Docker](https://docs.docker.com/get-docker/), [uv](https://docs.astral.sh/uv/getting-started/installation/) (que instala o Python 3.13 sozinho) e [Node.js](https://nodejs.org/) 22.22 ou mais recente.

**1. Configuração.** Na raiz do projeto, copie `.env.example` para `.env`. Se a porta 5432 já estiver em uso, mude `POSTGRES_PORT` no `.env`.

**2. Banco de dados.** Ainda na raiz:

```bash
docker compose up -d --wait
```

**3. Backend.** Em um terminal, na pasta `backend`:

```bash
uv sync
uv run manage.py migrate
uv run manage.py runserver
```

**4. Frontend.** Em outro terminal, na pasta `frontend`:

```bash
npm ci
npm run dev
```

Abra <http://localhost:5173>. A página deve dizer "O sistema está no ar".

Para criar o primeiro Administrador, que será usado a partir da Etapa 1, rode na pasta `backend`:

```bash
uv run manage.py createsuperuser
```

## Verificações

A integração contínua roda tudo isto a cada envio.

| Pasta | Comando | Para quê |
|---|---|---|
| `backend` | `uv run pytest` | Testes, no PostgreSQL |
| `backend` | `uv run ruff check .` e `uv run ruff format .` | Lint e formatação |
| `frontend` | `npm test` | Testes |
| `frontend` | `npm run lint` e `npm run format` | Lint e formatação |
| `frontend` | `npm run build` | Tipos e build de produção |

### Quando a API muda

Os tipos do frontend são gerados a partir do backend. Depois de alterar uma rota ou um campo, atualize os dois arquivos e inclua-os no commit:

```bash
# na pasta backend
uv run manage.py spectacular --file openapi.json --format openapi-json --validate --fail-on-warn
```

```bash
# na pasta frontend
npm run api:types
```

## Documentação

| Documento | Conteúdo |
|---|---|
| [01 · Produto](docs/01-produto.md) | Visão, módulos, fluxos, escopo do MVP e versões futuras |
| [02 · Regras de negócio](docs/02-regras-de-negocio.md) | Regras numeradas, transições de status, permissões e fórmulas dos indicadores |
| [03 · Arquitetura](docs/03-arquitetura.md) | Tecnologias e justificativas, API, segurança, infraestrutura e diretórios |
| [04 · Banco de dados](docs/04-banco-de-dados.md) | Diagrama entidade-relacionamento, restrições e índices |
| [05 · Plano e riscos](docs/05-plano-e-riscos.md) | Etapas com critérios de aceite e riscos técnicos |
| [06 · Decisões](docs/06-decisoes.md) | Decisões aprovadas e ajustes em relação ao briefing |

As regras têm código (`RN-07`, por exemplo). Testes e código devem citar esse código para que se saiba de onde veio cada comportamento. Se uma regra mudar, o documento muda no mesmo commit.
