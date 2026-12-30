# Sistema Interno de Gestão e Análise de Projetos

Plataforma interna para a equipe organizar ideias, assumir projetos, executar tarefas e acompanhar prazos e resultados.

**Situação atual:** planejamento e arquitetura propostos (Fases 1 e 2). Ainda não há código de aplicação. A implementação começa depois da aprovação das [decisões em aberto](docs/06-decisoes.md).

## Documentação

| Documento | Conteúdo |
|---|---|
| [01 · Produto](docs/01-produto.md) | Visão, módulos, fluxos, escopo do MVP e versões futuras |
| [02 · Regras de negócio](docs/02-regras-de-negocio.md) | Regras numeradas, transições de status, permissões e fórmulas dos indicadores |
| [03 · Arquitetura](docs/03-arquitetura.md) | Tecnologias e justificativas, API, segurança, infraestrutura e diretórios |
| [04 · Banco de dados](docs/04-banco-de-dados.md) | Diagrama entidade-relacionamento, restrições e índices |
| [05 · Plano e riscos](docs/05-plano-e-riscos.md) | Etapas com critérios de aceite e riscos técnicos |
| [06 · Decisões](docs/06-decisoes.md) | O que precisa de resposta e o que foi ajustado em relação ao briefing |

As regras têm código (`RN-07`, por exemplo). Testes e código devem citar esse código para que se saiba de onde veio cada comportamento. Se uma regra mudar, o documento muda no mesmo commit.
