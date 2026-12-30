# 05 · Plano e riscos

## 1. Etapas

Cada etapa entrega uma parte completa, do banco à tela, e só termina com testes passando e documentação atualizada.

```mermaid
flowchart LR
    E0[0 Fundação] --> E1[1 Acesso]
    E1 --> E2[2 Projetos]
    UX[UX: telas principais] --> E2
    E2 --> E3[3 Assumir]
    E3 --> E4[4 Tarefas]
    E4 --> E5[5 Ideias]
    E5 --> E6[6 Dashboard e produção]
    E6 --> MVP((MVP))
    MVP --> E7[7 Calendário]
    MVP --> E8[8 Notificações]
    MVP --> E9[9 Relatórios]
```

### MVP

| Etapa | Entrega | Pronta quando |
|---|---|---|
| **0. Fundação** ✅ | Estrutura, PostgreSQL local, configurações, modelo de usuário próprio, integração contínua, tokens visuais | Um clone novo sobe com os comandos do README; a integração contínua passa |
| **1. Acesso** ✅ | Login, convite, redefinição, perfis, desativação, telas Equipe e Minha conta, histórico das contas (sem tela ainda) | Não há cadastro público; usuário desativado perde o acesso na requisição seguinte; login bloqueia após tentativas repetidas |
| **UX** ✅ | Wireframes e protótipo de dashboard, lista e página de projeto, Kanban e ideias, em desktop e celular | Telas aprovadas antes da Etapa 2 |
| **2. Projetos** ✅ | Cadastro, página, transições, colaboradores, links, categorias, filtros, histórico | Toda transição válida e inválida testada; cada alteração aparece no histórico com autor |
| **3. Assumir** | Aba Disponíveis, assumir, designar, devolver, trocar líder, redistribuir projetos ao desativar alguém (RN-34) | Com 50 pedidos simultâneos, 1 vence e 49 recebem 409 |
| **4. Tarefas** | Kanban, lista, comentários, progresso, Minhas atividades | Quadro utilizável só por teclado; projeto sem tarefas mostra "Sem tarefas" |
| **5. Ideias** | Cadastro, avaliação, conversão | Conversão dupla é impossível; falha no meio não deixa dados parciais |
| **6. Dashboard e produção** | Indicadores, atenção necessária, filtros, deploy, backup, guias de uso | Números conferidos com um conjunto de dados conhecido; **backup restaurado com sucesso** |

Limites da Etapa 2, para não mostrar o que ainda não funciona:

- **Líder:** "Iniciar com líder", que sai direto do planejamento, entrou aqui, porque sem ela nenhum projeto chegaria a "Em andamento". Assumir, designar, devolver e trocar de líder são da Etapa 3. Até lá, um projeto publicado só pode voltar ao planejamento ou ser cancelado.
- **Concluir:** como ainda não há tarefas, todo projeto cai na segunda parte da RN-09 e só Coordenador ou Administrador conclui. O líder passa a concluir na Etapa 4.
- **Progresso e traço do prazo (UX-01):** entram com as tarefas. Na lista, a coluna Categoria ocupa esse lugar até lá.

A Etapa 0 inclui o modelo de usuário porque trocá-lo depois da primeira migração do Django é trabalhoso.

### V1.1

| Etapa | Entrega |
|---|---|
| **7. Calendário** | Mês, semana, linha do tempo e marcos |
| **8. Notificações** | Central interna, avisos de prazo e atraso, rotina diária |
| **9. Relatórios** | Indicadores da [seção 7 das regras](02-regras-de-negocio.md#7-indicadores), gráficos e CSV |

As três são independentes. A ordem pode mudar conforme o uso do MVP. Subtarefas e colaboradores por tarefa entram quando houver necessidade confirmada.

## 2. Testes

| Camada | O que cobre |
|---|---|
| Serviços (pytest com PostgreSQL) | Regras, transições, progresso, atraso, conversão |
| Permissões | Matriz completa: cada perfil em cada ação |
| Concorrência | Assumir, converter e editar ao mesmo tempo, com transações reais |
| Interface (Vitest) | Estados de erro, vazio e carregamento |
| Ponta a ponta (Playwright) | Assumir projeto, concluir tarefa, converter ideia, em desktop e celular |

Os testes usam PostgreSQL, não SQLite: o SQLite não tem `SELECT ... FOR UPDATE`, e o teste de concorrência perderia o sentido.

Dados de demonstração virão de um comando próprio, com nomes prefixados por `[DEMO]`, que se recusa a rodar em produção.

## 3. Riscos

| Risco | Prob. | Impacto | Resposta |
|---|:-:|:-:|---|
| A equipe não adota e mantém controles paralelos | Alta | Alto | Entregar o MVP a um grupo pequeno; exigir o mínimo de campos; medir uso antes da V1.1 |
| Escopo cresce antes do primeiro uso | Alta | Alto | MVP fechado neste documento; pedidos novos vão para a V1.1 |
| Falha de permissão expõe ou altera dados | Média | Alto | Regra em um só lugar e teste da matriz inteira |
| Perda de dados em servidor próprio | Média | Alto | Backup externo e restauração testada antes do uso real |
| Requisito de várias empresas aparece tarde | Baixa | Alto | Decisão D1: uma única empresa; rever cedo se mudar |
| Progresso engana por tarefas de tamanhos diferentes | Média | Médio | Exibir a contagem; avaliar pesos só se o problema aparecer |
| Dependência de uma só pessoa na manutenção | Média | Médio | Poucas tecnologias, documentação e testes |
| API e interface divergem | Média | Médio | Tipos gerados do contrato e verificados na integração contínua |
| Incompatibilidade entre versões do frontend | Baixa | Médio | Versões travadas; TypeScript mantido em 5.9 |
| Consultas lentas no dashboard | Baixa | Médio | Agregar no banco; medir com o volume da meta |

O maior risco não é técnico. O sistema só será útil se atualizar uma tarefa for mais rápido do que mandar uma mensagem no grupo.

## 4. Próximo passo

O protótipo de UX das telas principais, que precisa ser aprovado antes da Etapa 2 (Projetos). A única decisão em aberto é a hospedagem (D7), necessária na Etapa 6.
