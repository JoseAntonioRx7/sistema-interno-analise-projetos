# 07 · Protótipo de UX

**Situação:** aprovado, com as seis decisões abaixo. As telas reais seguem este protótipo.

**Protótipo navegável:** <https://claude.ai/artifact/JVJiZL1HB6eEYoS62YHmJc> (privado; só abre para quem recebeu acesso)

Os dados são de demonstração e ficam na memória da página: recarregar volta ao início. O protótipo serve para decidir telas e fluxos. Ele não é código do sistema e não será reaproveitado como tal.

## 1. O que está representado

| Tela | O que funciona |
|---|---|
| Dashboard | Filtros, totais que levam à lista, atenção necessária, ritmo, prazos, conclusões por período e atividade recente |
| Projetos | Abas Todos, Disponíveis e Meus; busca, filtros, cadastro e assumir, com o caso de outra pessoa chegar antes |
| Página do projeto | Visão geral, tarefas em quadro ou lista, histórico e ações de status com motivo |
| Tarefa | Painel lateral com status, responsável, prazo e comentários |
| Minhas atividades | Tarefas da pessoa, agrupadas por prazo |
| Ideias | Registro, avaliação, rejeição com justificativa e conversão em projeto |

"Ver como" alterna entre Coordenador e Integrante e aplica a [matriz de permissões](02-regras-de-negocio.md#6-permissões). É um recurso do protótipo, não do sistema.

Ficaram de fora: Equipe e Minha conta, que já existem no sistema; calendário e relatórios, que são da V1.1; edição de projeto e gestão de colaboradores; designar líder, reabrir e reativar; e comentários em ideias, que na Etapa 5 seguiram os da tarefa.

## 2. Decisões de UX

| Código | Decisão | Motivo |
|---|---|---|
| UX-01 | A barra de progresso mostra também um traço com **quanto do prazo já passou** | "8 de 12 tarefas" não diz se o projeto vai bem. Comparar trabalho e tempo na mesma barra diz |
| UX-02 | "Concluir projeto" só vira botão principal quando não há tarefa aberta. Antes disso, fica em "Mais ações" | O destaque deve ir para o que é possível fazer agora |
| UX-03 | O quadro mostra as três tarefas concluídas mais recentes e um botão para ver as demais | A coluna cresce sem parar e empurra o restante |
| UX-04 | No celular, as tarefas abrem em lista; o quadro continua disponível | Cinco colunas não cabem na tela de um telefone |
| UX-05 | A aba Disponíveis mostra objetivo, prazo e tarefas previstas de cada projeto, em vez da tabela | Quem vai assumir precisa entender o trabalho, não comparar colunas |
| UX-06 | Totais em uma faixa de texto, sem cartões nem gráficos no dashboard | O destaque da tela é "Atenção necessária" |

### Diferenças entre o protótipo e o sistema

- **Painel da tarefa:** só o status muda na hora. Responsável, prazo e demais dados mudam em "Editar tarefa", com salvar explícito. Várias alterações viram um registro no histórico, e o sistema consegue avisar se outra pessoa salvou antes.
- **Dashboard:** "Em espera" e "Bloqueados" são totais separados, para que cada número abra uma lista com a mesma contagem. "Sem responsável" virou "Disponíveis", o nome da aba que ele abre. Um projeto atrasado e bloqueado mostra os dois motivos. No fim da página, "Como os números são calculados" traz as definições.
- **Filtro por líder:** existe também na lista de projetos, para o total do dashboard e a lista mostrarem o mesmo recorte.
- **Ideias:** a lista ganhou busca por nome ou autor. O registro abre em painel lateral, com os três campos obrigatórios e a opção de detalhar já na hora. O potencial é gravado junto com a aprovação, e não ao ser escolhido, para virar um só registro no histórico. A conversão usa a página de novo projeto, já preenchida, e não uma janela: são nove campos para revisar.
- **Seleção na lista de ideias:** uma barra à esquerda, no lugar do fundo colorido, sobre o qual a etiqueta "Nova ideia" sumia.
- **Lista de projetos:** a coluna Tarefas ocupa o lugar de Categoria, que continua no filtro e na página do projeto.

### Cálculo do traço (UX-01)

`prazo decorrido = dias desde o início real ÷ dias entre o início real e o prazo atual`, limitado a 100%.

- Aparece só em projetos em andamento, em espera ou bloqueados que tenham prazo.
- **Limitação:** supõe trabalho distribuído por igual no tempo. Traço à frente da barra é um sinal para olhar o projeto, não prova de atraso. O atraso continua definido pela RN-15.
