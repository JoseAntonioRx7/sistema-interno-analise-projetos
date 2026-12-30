# 06 · Decisões

## 1. Decisões aprovadas

Todas as recomendações foram aprovadas em 30/12/2026. Vale sempre a opção marcada como recomendada; as alternativas ficam registradas para o caso de revisão.

### Antes da Etapa 1

**D1. O sistema atende uma única empresa, sem acesso de clientes externos?**
- **A. Sim (recomendado).** Mais simples e coerente com "sistema interno".
- **B. Várias empresas ou acesso de clientes.** Exige isolar dados em todas as tabelas e consultas.
- *Esta é a decisão mais cara de reverter.* Se surgir a intenção de vender o sistema como produto, ela deve ser revista o quanto antes.

**D2. Todos os usuários veem todos os projetos?**
- **A. Sim (recomendado).** O briefing diz que integrantes veem "todos os projetos cadastrados".
- **B. Há projetos restritos.** O briefing também fala em "informações autorizadas" para o Visualizador, o que pode indicar isso. Exige regra de visibilidade em cada consulta e indicador.

**D3. Como as pessoas entram?**
- **A. E-mail e senha, com convite por link (recomendado).** Não depende de serviço externo. O administrador copia o link e envia pelo canal que preferir.
- **B. Conta Google ou Microsoft da empresa.** Mais seguro e sem senhas novas, mas só serve se todos já usam o mesmo provedor. Pode ser incluído depois.

### Antes da Etapa 3

**D4. Assumir um projeto exige aprovação?**
- **A. Não, efeito imediato (recomendado).** Mantém a autonomia. O coordenador vê no histórico e pode trocar o líder.
- **B. Sim, o coordenador aprova.** Mais controle, mas cria fila, um estado a mais e projetos parados aguardando resposta.
- Em ambos os casos, recomendo não limitar projetos por pessoa no MVP: a tela mostra a carga atual antes de confirmar.

**D5. Quem conclui um projeto?**
- **A. O líder, se não houver tarefas abertas (recomendado).**
- **B. O líder solicita e o coordenador valida.** Faz sentido se houver uma verificação de qualidade formal.

**D6. Documentos serão links ou arquivos enviados?**
- **A. Links (recomendado).** Aproveita o Drive ou equivalente, já com suas permissões.
- **B. Upload.** Exige armazenamento, limite de tamanho, verificação de arquivos e backup próprio.

### Antes do primeiro uso real

**D7. Onde o sistema será hospedado?** *(em aberto: a recomendação depende de haver alguém para cuidar do servidor)*
- **A. Um servidor virtual com Docker Compose (recomendado se alguém puder cuidar dele).** Custo previsível, com atualizações e backup sob responsabilidade da equipe.
- **B. Plataforma gerenciada com PostgreSQL gerenciado (recomendado se ninguém puder).** Menos operação, custo mensal normalmente maior.
- A arquitetura funciona nos dois casos.

## 2. Ajustes em relação ao briefing

Estes pontos mudam ou completam o texto original e fazem parte da aprovação.

| Briefing | Proposta | Motivo |
|---|---|---|
| Status "Ideia em planejamento" | "Em planejamento" | Já existe um módulo de Ideias com status próprios; a mesma palavra nos dois lugares confunde |
| Tabelas Roles e Permissions | Perfil como campo do usuário e regras em código | São quatro perfis fixos, e metade das regras depende da relação com o projeto, que essas tabelas não expressam |
| "Gerenciamento de permissões" | O administrador define o perfil de cada pessoa | Editar a matriz pela tela multiplicaria as combinações a testar |
| Tabela Subtasks | Subtarefa é uma tarefa com tarefa principal | Os campos são os mesmos |
| "Prioridade ou potencial" da ideia | Potencial, definido por quem avalia | Prioridade só faz sentido depois que vira projeto |
| Prioridade sem valores definidos | Baixa, média, alta e crítica | Valores usuais |
| Backup e deploy na Fase 7 | Antes do primeiro uso real | Dados reais sem backup testado são um risco desnecessário |

## 3. Decisões técnicas propostas

| Tema | Escolha | Detalhes |
|---|---|---|
| Backend | Django 5.2 LTS com Django REST Framework | [Arquitetura](03-arquitetura.md#2-tecnologias) |
| Frontend | React com TypeScript e Vite | [Arquitetura](03-arquitetura.md#2-tecnologias) |
| Autenticação | Sessão em cookie, sem JWT | [Arquitetura](03-arquitetura.md#5-segurança) |
| Líder do projeto | Campo no projeto, não linha em ProjectMembers | [Banco de dados](04-banco-de-dados.md#2-escolhas-de-modelagem) |
| Fila de tarefas em segundo plano | Nenhuma; comando agendado | [Arquitetura](03-arquitetura.md#6-infraestrutura) |
