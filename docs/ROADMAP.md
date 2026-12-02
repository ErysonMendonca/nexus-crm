# Nexus CRM — Roadmap, Decomposição de Tarefas e Critérios de Aceite

- **Versão do documento:** 1.0 (Planejamento Inicial)
- **Data:** 02/12/2026
- **Base de referência:** Seções 09 e 10 de `PROJECT NEXUS CRM | MASTER SPECIFICATION v1.0`
- **Estado:** Fases 01 a 07 concluidas e verificadas em 02/12/2026 — MVP completo (RF-01 a RF-12), seguranca/isolamento validados, auditoria E2E desktop/mobile aprovada, capturas reais em `docs/assets/` e documentacao publica pronta para portfolio.

---

## 1. Recalibração de Esforço e Cronograma

A estimativa original de **40 horas** (14 sessões de 3h) foi registrada na especificação como meta otimista sujeita à revisão técnica. Após decompor os 12 módulos funcionais, a segurança obrigatória (Argon2id, sessões revogáveis, CSRF, isolamento multi-tenant no SQLite e testes de autorização), acessibilidade (Kanban sem arrastar + temas claro/escuro) e limitações do ambiente local (Windows 10 dual-core sob restrição de RAM), a estimativa realista foi recalibrada para **68 horas** (faixa esperada: **62h a 76h**, ~22–24 sessões de 3 horas), sem sacrificar segurança nem qualidade.

| Fase | Entregável Principal | Orig. (h) | Revisada (h) | Justificativa da Recalibração |
| :--- | :--- | :---: | :---: | :--- |
| **01 Fundação** | Monorepo, pinning, design system, banco, seed, auth/sessão e RBAC base | 6 | **12** | Inclui FKs compostas SQLite, Argon2id + refresh/revogação + CSRF, design system dark/light completo e setup de testes. |
| **02 Gestão Comercial** | Clientes, oportunidades, Kanban (dnd + acessível), interações e histórico | 8 | **14** | Fluxo mais denso do produto: transações atômicas, reabertura, transferências, filtros, acessibilidade no Kanban e histórico completo. |
| **03 Dashboard** | KPIs reais, gráficos Recharts, filtros de período/escopo e serviço único de métricas | 5 | **8** | Fonte única de cálculo (`metrics.service.ts`) com fuso `America/Recife` e validação de coerência entre períodos. |
| **— Marco Antecipado** | **Demonstração funcional parcial (Núcleo Comercial + Dashboard)** | — | *(34h acum.)* | Captura das primeiras imagens reais para divulgação enquanto os módulos de gestão avançam. |
| **04 Equipes e Metas** | Usuários, vínculos gerente–consultor, redistribuição, metas, ranking e projeção | 6 | **10** | Inclui regras de desativação imediata, redistribuição com histórico e metas em 3 escopos (org/equipe/individual). |
| **05 Produtividade e Config.** | Agenda/tarefas, calendário, relatórios, exportação CSV segura, configurações e auditoria | 5 | **12** | Abrange 4 módulos (RF-09, RF-10, RF-11, RF-12), sanitização anti-CSV Injection e gerenciamento completo de etapas do funil. |
| **06 Qualidade e Segurança** | Suíte completa de testes de isolamento/RBAC, responsividade mobile e regressões | 6 | **7** | Cobertura sistemática da matriz mínima da Seção 09 e auditoria de cabeçalhos, logs e responsividade. |
| **07 Portfólio** | `README.md`, roteiro de demo, capturas reais, apresentação e verificação de build limpo | 4 | **5** | Validação de instalação limpa do zero, documentação pública e definição de licença/publicação. |
| **Total** | **MVP Completo Verificável** | **40** | **68** | Meta realista (~23 sessões de 3h) com margem de segurança técnica. |

> **Regra de progresso:** nenhum módulo funcional é considerado concluído apenas por existir plano, tela estática ou mockup. Uma tarefa só é marcada como pronta quando atende a todos os seus critérios de aceite e passa em testes, lint e build.

---

## 2. Decomposição Detalhada das Fases

### Fase 01 — Fundação (12h)

#### `T01.1` — Inicialização do Monorepo, Git e Qualidade Base (2h)
- **Dependências:** Aprovação do planejamento.
- **Entregas:** `git init`, `.gitignore`, `.env.example`, `package.json` raiz com npm workspaces (`apps/web`, `apps/api`, `packages/shared`), `tsconfig.base.json`, ESLint 9 flat config, Prettier, Vitest configurado (com `maxWorkers: 2` e scripts compatíveis com Windows/`cross-env`).
- **Critérios de aceite:**
  - `npm install` executa sem falhas de `node-gyp` no Windows 10 com Node 24.
  - `npm run lint`, `npm run typecheck` e `npm run build` passam nos 3 workspaces vazios.
  - Variáveis de ambiente validadas com Zod no boot da API; nenhum segredo real versionado.
- **Testes:** Teste unitário de validação do `env.ts` (falha quando `JWT_ACCESS_SECRET` ausente ou curto).

#### `T01.2` — Pacote Compartilhado `@nexus/shared` (1,5h)
- **Dependências:** `T01.1`.
- **Entregas:** Enums de domínio (`UserRole`, `StageType`, `CustomerClassification`, `DealPriority`, `InteractionType`, `TaskType`, `TaskStatus`, `GoalScope`), utilitários de centavos/BRL (`formatBRL`, `parseBRLToCents`), helpers de erro padronizado e schemas Zod base.
- **Critérios de aceite:** Web e API importam tipos e validadores diretamente de `@nexus/shared` sem duplicação.
- **Testes:** Testes unitários de conversão centavos/moeda (valores zero, decimais, rejeição de negativos) e schemas base.

#### `T01.3` — Banco de Dados SQLite, Prisma 6.19.3 e Seed Fictício (2,5h)
- **Dependências:** `T01.2`.
- **Entregas:** `apps/api/prisma/schema.prisma` com todas as 11 tabelas, chaves únicas/estrangeiras compostas, migration inicial (incluindo índice parcial de e-mail ativo em `customers`, `CHECK` constraints e validação de org em FKs opcionais), inicialização de `PRAGMA foreign_keys = ON` e `WAL`, e `seed.ts` idempotente com 2 organizações fictícias.
- **Critérios de aceite:**
  - `prisma migrate dev` e `prisma db seed` executam do zero e de forma idempotente (rodar seed 2x não duplica registros).
  - Inserção direta tentando vincular Deal da Org A a Customer da Org B falha com erro de FK no SQLite.
- **Testes:** Teste de integração validando FKs compostas entre organizações e unicidade parcial de e-mail de cliente ativo.

#### `T01.4` — Autenticação, Sessões Revogáveis, CSRF, Rate Limiting e Escopo RBAC (3,5h)
- **Dependências:** `T01.3`.
- **Entregas:** Módulo `auth` (`POST /auth/login`, `/refresh`, `/logout`, `/change-password`, `GET /auth/me`, `PATCH /auth/preferences`), hash `@node-rs/argon2` (19 MiB), cookies `HttpOnly`, validação CSRF (`Origin` + `X-CSRF-Token`), rate limit in-memory, `ActorContext` (`scope.ts`), middleware `authorize` e `errorHandler` padronizado com `redact` de logs.
- **Critérios de aceite:**
  - Login válido emite cookies e retorna perfil/org sem expor `passwordHash`.
  - Login inválido (e-mail inexistente, senha errada ou usuário inativo) retorna `401` com mensagem genérica.
  - Logout revoga sessão no SQLite e bloqueia reuso imediato do token.
  - Alteração de senha invalida sessões anteriores (`token_version`).
  - Rate limit retorna `429` após exceder limite no login.
- **Testes (Matriz Seção 09 — Login válido/inválido/logout):** Testes de integração via `fastify.inject()` cobrindo login, erro genérico, conta inativa, refresh com rotação, replay de refresh revogado, logout, troca de senha, bloqueio CSRF e rate limit.

#### `T01.5` — Design System, App Shell Responsivo e Tela de Login (2,5h)
- **Dependências:** `T01.1`, `T01.4`.
- **Entregas:** Tailwind v4 + tokens de tema escuro (`#0B1120`, `#111827`, `#8B5CF6`, `#06B6D4`, `#22C55E`, `#F59E0B`, `#EF4444`) e tema claro, fonte `Inter` local (`@fontsource/inter`), componentes base `shadcn/ui` (Button, Input, Card, Dialog, Select, Badge, Table, Toast, Skeleton, EmptyState), `AppShellLayout` (sidebar desktop + drawer mobile), alternador de tema, `apiClient` com envio automático de `X-CSRF-Token` e auto-refresh, rotas protegidas e página `/login`.
- **Critérios de aceite:**
  - Fluxo real de login/logout funcionando no navegador com redirecionamento seguro e persistência após F5.
  - Navegação adaptada em desktop (≥1024px) e mobile (375px), com foco visível e alternância funcional entre tema claro e escuro.
- **Testes:** Teste de componente (Vitest + Testing Library) para formulário de login (validação, erro de API, envio) e proteção de rota.

---

### Fase 02 — Gestão Comercial (14h)

#### `T02.1` — Módulo de Clientes — API e Regras de Negócio (3h)
- **Dependências:** `T01.4`.
- **Entregas:** Rotas `/customers` (CRUD, busca, filtros, paginação, `/archive`, `/restore`, `/transfer`), validação de e-mail único entre ativos da org, registro de auditoria e preservação de histórico nas transferências.
- **Critérios de aceite:**
  - Consultor lista/edita/arquiva apenas clientes atribuídos a si; Gerente vê equipe; Admin vê org inteira.
  - E-mail duplicado entre ativos na mesma org retorna `409`; arquivar permite recadastrar ou restaurar validando conflito.
  - Transferência valida usuário destino ativo na mesma org/escopo e grava evento auditável.
- **Testes (Matriz Seção 09 — Isolamento + Transferência):** Testes de integração para isolamento cross-org (`404`), isolamento entre consultores (`404`), bloqueio de transferência por consultor (`403`), transferência preservando histórico e duplicidade de e-mail.

#### `T02.2` — Módulo de Clientes — Interface Completa (3h)
- **Dependências:** `T01.5`, `T02.1`.
- **Entregas:** Página `/clientes` (busca com debounce, filtros de classificação/responsável/arquivados, paginação, criação/edição em modal/drawer, confirmação de arquivamento, ação de transferência condicionada a permissão) e página `/clientes/:id` (resumo, notas, oportunidades associadas e timeline cronológica de interações).
- **Critérios de aceite:** Estados vazio/carregamento/erro tratados, toasts de feedback, botões restritos ocultos conforme perfil e responsividade mobile verificada.
- **Testes:** Teste de renderização/interação dos filtros e criação de cliente com validação de campos obrigatórios.

#### `T02.3` — Módulo de Oportunidades, Etapas (Leitura) e Movimentação Atômica — API (3,5h)
- **Dependências:** `T02.1`.
- **Entregas:** Rotas `GET /pipeline/stages`, `/deals` (CRUD, visualização `list` e `kanban` com totais por etapa, `/move`, `/transfer`, `/archive`, `/restore`, `/history`). Transações atômicas gravando `deal_history` e `audit_logs`, regra de `closed_at`, obrigatoriedade de `loss_reason` para etapa `LOST` e reabertura preservando histórico.
- **Critérios de aceite:**
  - Valor negativo rejeitado (`422`).
  - Vínculos de `customerId`, `stageId` e `ownerId` de outra organização rejeitados.
  - Mover para `LOST` sem `lossReason` retorna `422`; mover para `WON` preenche `closedAt`; reabrir limpa `closedAt`/`lossReason` sem apagar `deal_history`.
- **Testes (Matriz Seção 09 — Movimentação de negócio + Isolamento):** Testes de integração cobrindo criação, movimentação, perda com/sem motivo, reabertura, transferência de responsável e bloqueios cross-org/cross-consultor.

#### `T02.4` — Módulo de Interações Comerciais — API e Timeline UI (2h)
- **Dependências:** `T02.2`, `T02.3`.
- **Entregas:** Rotas `GET/POST /customers/:id/interactions`, componente reutilizável de Timeline (exibindo autor, ícone do tipo, vínculo opcional com oportunidade e data formatada em `America/Recife`) e formulário de novo registro na ficha do cliente e no detalhe da oportunidade.
- **Critérios de aceite:** Interação persistida aparece imediatamente após gravação e permanece após reload; acesso fora do escopo do cliente/negócio é bloqueado (`404`).
- **Testes:** Testes de integração validando criação/listagem cronológica e bloqueio cross-tenant/cross-consultor.

#### `T02.5` — Quadro Kanban (`dnd-kit`) e Detalhe da Oportunidade — UI (2,5h)
- **Dependências:** `T02.3`, `T02.4`.
- **Entregas:** Página `/crm` com visão Kanban + alternância para lista, cards com título, cliente, valor BRL tabular, prioridade, previsão e responsável; somatório monetário e contador por coluna; arrastar-e-soltar via `dnd-kit`; **alternativa acessível sem arrastar** (menu/ação "Mover para etapa..." operável por teclado); modal automático solicitando `lossReason` ao mover para etapa `LOST`; drawer/página de detalhe do negócio com histórico (`deal_history`) e interações.
- **Critérios de aceite:**
  - Fluxo da Demonstração Principal (criar cliente → criar negócio R$ 1.200,00 → mover para Proposta → registrar contato → fechar como Ganho → F5) funciona integralmente e mantém totais e histórico consistentes.
  - Movimentação funciona tanto via drag-and-drop quanto exclusivamente por teclado.
- **Testes:** Teste de componente validando movimentação acessível por menu/teclado e abertura obrigatória do diálogo de motivo de perda.

---

### Fase 03 — Dashboard e Marco de Demonstração Antecipada (8h)

#### `T03.1` — Serviço Único de Métricas e Endpoint `GET /dashboard` (4h)
- **Dependências:** `T02.3`.
- **Entregas:** `apps/api/src/modules/reports/metrics.service.ts` implementando todas as fórmulas oficiais da Seção 06 (vendas ganhas, conversão sem divisão por zero, pipeline aberto, clientes ativos, progresso de meta, série temporal de evolução e distribuição por etapa do funil) respeitando fuso `America/Recife` e escopo RBAC; rota `GET /dashboard`.
- **Critérios de aceite:**
  - Nenhum dado mockado; indicadores refletem exatamente os negócios fechados/abertos no banco dentro do intervalo filtrado.
  - Filtros de período (7d, 30d, mês atual, mês anterior, personalizado) e escopo (organização/equipe/consultor conforme permissão) aplicam limites corretos de fuso horário.
- **Testes:** Testes unitários e de integração com massa controlada (0 fechamentos, ganhos + perdas, reabertura alterando total, mudança de fuso/borda de mês, isolamento de escopo).

#### `T03.2` — Dashboard Visual com Recharts e Filtros Interativos (4h)
- **Dependências:** `T01.5`, `T03.1`.
- **Entregas:** Página `/dashboard` com cards KPI (faturamento ganho, conversão, pipeline aberto, clientes ativos, meta atingida), gráfico de evolução de vendas (`AreaChart`/`BarChart` Recharts), gráfico de distribuição do funil, resumo de próximas tarefas/pendências e barra de filtros de período/escopo sincronizada na URL.
- **Critérios de aceite:**
  - Fechar a oportunidade de R$ 1.200,00 como ganha atualiza imediatamente faturamento, conversão e gráfico após navegação/reload.
  - Gráficos legíveis em temas escuro e claro e responsivos em mobile.
  - **Marco de Demonstração Antecipada atingido:** capturar primeiras telas reais do fluxo comercial + dashboard.
- **Testes:** Teste de componente cobrindo estados de loading, vazio (sem vendas no período) e renderização dos KPIs formatados em BRL.

---

### Fase 04 — Equipes e Metas (10h)

#### `T04.1` — Gestão de Usuários e Equipes — API e UI (4,5h)
- **Dependências:** `T02.1`, `T03.1`.
- **Entregas:** Rotas `/users` e `GET /teams` com indicadores individuais; tela `/equipes` com listagem de usuários/equipes, modal de cadastro (`ADMIN`), edição de perfil/gerente, ativação/desativação com confirmação e fluxo de redistribuição de carteira de clientes/oportunidades preservando histórico.
- **Critérios de aceite:**
  - Desativar um usuário revoga suas sessões no banco e retorna `401` na próxima requisição.
  - Vincular consultor a gerente de outra organização ou a usuário inativo é rejeitado (`422`).
  - Gerente visualiza somente sua equipe e não consegue criar/desativar contas (`403`).
- **Testes:** Testes de integração de criação de usuário, vínculo cross-org bloqueado, desativação imediata e redistribuição de carteira preservando histórico.

#### `T04.2` — Módulo de Metas, Ranking e Projeção Simples — API e UI (5,5h)
- **Dependências:** `T03.1`, `T04.1`.
- **Entregas:** Rotas `/goals` (`GET`, `POST`, `PATCH`, `POST /:id/archive`) integradas ao `metrics.service.ts` para apurar realizado, percentual (nulo quando meta ausente/zero), saldo/excedente, ranking ordenado e projeção simples com flag `isEstimate: true`; página `/metas` com visão organizacional, por equipe e individual, barras de progresso, tabela de ranking e formulário validado de criação/edição.
- **Critérios de aceite:**
  - Rejeita `targetCents <= 0`, `periodEnd < periodStart` ou escopo incompatível (`INDIVIDUAL` sem `userId`, `TEAM` sem `managerId`).
  - Projeção sempre exibe selo visual explícito **"Estimativa"**.
  - Valores realizados coincidem com Dashboard e Relatórios no mesmo período.
- **Testes (Matriz Seção 09 — Metas):** Testes unitários/integração das fórmulas de percentual, saldo, projeção (período futuro, em andamento e encerrado), ranking e permissões de criação/visualização.

---

### Fase 05 — Produtividade, Relatórios, Configurações e Auditoria (12h)

#### `T05.1` — Agenda e Tarefas (Lista + Calendário) — API e UI (4h)
- **Dependências:** `T02.3`.
- **Entregas:** Rotas `/tasks` (`GET`, `POST`, `PATCH`, `/:id/complete`, `/:id/reopen`) com cálculo dinâmico de `isOverdue`; página `/agenda` com abas/visões **Lista** (filtros: pendentes, vencidas, concluídas, prioridade, tipo, responsável) e **Calendário** (navegação mensal/semanal por período), além de criação rápida vinculada a cliente/oportunidade.
- **Critérios de aceite:**
  - Tarefa com `dueAt < now` e status aberto é destacada como vencida.
  - Concluir grava `completedAt` e mantém a tarefa consultável no histórico (não exclui).
  - Consultor vê/cria somente próprias; Gerente gerencia equipe; Admin gerencia organização.
- **Testes (Matriz Seção 09 — Agenda):** Testes de integração cobrindo vencimento dinâmico, conclusão/reabertura, filtros de período/status e isolamento de escopo.

#### `T05.2` — Relatórios Comerciais e Exportação CSV Segura — API e UI (3,5h)
- **Dependências:** `T03.1`.
- **Entregas:** Rotas `GET /reports/sales` e `GET /reports/sales/export` usando exatamente o mesmo `metrics.service.ts` do Dashboard; utilitário `csv.ts` com UTF-8 BOM e neutralização de fórmulas maliciosas (`=`, `+`, `-`, `@`, `\t`, `\r`); registro de exportação em `audit_logs`; página `/relatorios` com filtros, tabelas por período/consultor/negócios e botão funcional "Exportar CSV".
- **Critérios de aceite:**
  - Totais de vendas ganhas, conversão e volume de negócios no relatório coincidem 100% com o Dashboard para os mesmos filtros.
  - CSV exportado por Consultor contém exclusivamente seus dados; nomes de clientes/negócios iniciando com `=CMD|...` ou `+1+1` são prefixados com `'`.
- **Testes (Matriz Seção 09 — Relatórios e CSV):** Testes de equivalência Dashboard vs Relatório, autorização no endpoint de exportação e testes unitários/integração de sanitização anti-CSV Injection.

#### `T05.3` — Configurações da Organização, Perfil e Gestão de Etapas do Funil (2,5h)
- **Dependências:** `T02.3`, `T01.5`.
- **Entregas:** Rotas `GET/PATCH /organization`, `POST/PATCH/DELETE /pipeline/stages`, `POST /pipeline/stages/reorder`; página `/configuracoes` com abas **Perfil & Senha**, **Aparência (Tema)**, **Organização** (`ADMIN`) e **Etapas do Funil** (`ADMIN` — criar, editar nome/cor/tipo, reordenar sem perder negócios, excluir com transferência obrigatória quando houver negócios vinculados).
- **Critérios de aceite:**
  - Tentar excluir etapa com negócios sem `transferToStageId` retorna `409`; informar `transferToStageId` transfere os negócios em transação atômica e preserva histórico.
  - Impede remover a última etapa `OPEN`, `WON` ou `LOST` da organização.
  - Reordenar etapas reflete imediatamente no Kanban sem desconectar nenhum negócio.
- **Testes:** Testes de integração cobrindo reordenação atômica, bloqueio de exclusão com negócios (`409`), exclusão com transferência e proteção contra remoção da última etapa de cada tipo.

#### `T05.4` — Módulo de Auditoria — API e Visualização (2h)
- **Dependências:** `T04.1`, `T05.1`, `T05.2`, `T05.3`.
- **Entregas:** Rota `GET /audit-logs` com filtros por entidade, ação, ator e período dentro do escopo autorizado; página `/auditoria` (e painel contextual nas fichas de cliente/negócio) exibindo eventos legíveis em PT-BR com timestamp em `America/Recife`.
- **Critérios de aceite:**
  - Eventos críticos (login/alteração de senha, criação/transferência/arquivamento de clientes e negócios, movimentações, mudanças em etapas/organização/usuários, exportação CSV) aparecem registrados.
  - Nenhum registro contém `password`, `passwordHash`, `refreshToken` ou `cookie`.
- **Testes:** Testes de integração verificando sanitização de metadados e escopo de leitura de auditoria por perfil (`ADMIN` vs `MANAGER` vs `CONSULTANT` vs outra org).

---

### Fase 06 — Qualidade, Segurança e Responsividade (7h)

#### `T06.1` — Suíte de Auditoria de Isolamento Multi-Tenant e RBAC (3h)
- **Dependências:** Fases 01–05 concluídas.
- **Entregas:** Matriz automatizada de testes de segurança percorrendo **todos os endpoints protegidos** com 4 atores (`Admin Org A`, `Manager Org A`, `Consultant A1`, `Admin Org B`), validando `401`, `403`, `404` e rejeição de `organizationId`/`role` injetados no payload.
- **Critérios de aceite:** 100% dos endpoints protegidos cobertos; zero vazamento cross-org ou cross-consultor.
- **Testes:** Suíte `apps/api/test/security/isolation.spec.ts` aprovada.

#### `T06.2` — Verificação de Responsividade, Acessibilidade e Correção de Regressões (2,5h)
- **Dependências:** `T06.1`.
- **Entregas:** Inspeção sistemática de todas as telas em viewports desktop (1366×768 / 1440×900) e mobile (375×812), temas claro e escuro, navegação por teclado (incluindo Kanban sem mouse), verificação de zero botões mortos/fictícios e correção dos bugs encontrados.
- **Critérios de aceite:** Todas as rotas utilizáveis em desktop e celular sem overflow horizontal indesejado, contraste adequado e foco visível.
- **Testes (Matriz Seção 09 — Responsividade):** Checklist verificado + testes de renderização mobile da navegação e formulários críticos.

#### `T06.3` — Verificação de Build, Lint, Memória e Fluxo Completo E2E (1,5h)
- **Dependências:** `T06.2`.
- **Entregas:** Execução completa de `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, reset limpo de banco (`migrate reset` + `seed`) e execução manual/automatizada do roteiro completo da Demonstração Principal monitorando consumo de RAM.
- **Critérios de aceite:** Zero erros de lint/TS/testes/build; pico de memória confortável no ambiente Windows local.

---

### Fase 07 — Portfólio e Apresentação (5h)

#### `T07.1` — `README.md` Profissional e Roteiro de Demonstração (2h)
- **Dependências:** `T06.3`.
- **Entregas:** `README.md` na raiz contendo: visão do problema e solução, funcionalidades implementadas, arquitetura, pré-requisitos, passo a passo verificado de instalação/migração/seed/execução/testes/build no Windows, credenciais fictícias de demonstração, limitações conhecidas do MVP e aviso explícito de projeto autoral com dados fictícios.
- **Critérios de aceite:** Um desenvolvedor consegue clonar o repositório e subir o sistema do zero seguindo exatamente o `README.md`.

#### `T07.2` — Capturas Reais, Capa Visual e Material de Portfólio (2h)
- **Dependências:** `T07.1`.
- **Entregas:** Capturas reais (sem mocks) do Dashboard, Clientes, Kanban, Metas, Agenda, Relatórios e versão mobile (em tema escuro e claro), organização dos assets em `docs/assets/` e roteiro de vídeo curto demonstrando o fluxo completo.
- **Critérios de aceite:** Todas as imagens refletem o sistema funcionando com dados fictícios coerentes e identidade visual Nexus.

#### `T07.3` — Checklist de Publicação, Licença e Viabilidade Gratuita (1h)
- **Dependências:** `T07.2`.
- **Entregas:** Arquivo `LICENSE` (conforme decisão D6), revisão final de histórico Git (sem segredos, sem `.env`, sem arquivos temporários `.db`) e parecer técnico documentado sobre opções de deploy gratuito (R$ 0) para demonstração futura.
- **Critérios de aceite:** Repositório pronto para publicação no GitHub, Workana, 99Freelas e LinkedIn.

---

## 3. Matriz de Rastreabilidade (Requisitos × Regras × Testes)

| Item da Especificação | Tarefas que Implementam | Validação / Teste Obrigatório |
| :--- | :--- | :--- |
| **RF-01** Autenticação | `T01.4`, `T01.5` | Cenário 1: Login válido, inválido, inativo, logout, refresh, CSRF, rate limit |
| **RF-02** Dashboard | `T03.1`, `T03.2` | Indicadores calculados no banco, filtros de período/escopo, reload |
| **RF-03** Clientes | `T02.1`, `T02.2` | CRUD, duplicidade e-mail ativo, arquivamento lógico, transferência |
| **RF-04** Oportunidades | `T02.3`, `T02.5` | Validação centavos >= 0, vínculos mesma org, fechamento/perda/reabertura |
| **RF-05** Kanban | `T02.3`, `T02.5` | Cenário 4: Drag-and-drop + ação acessível sem arrastar, histórico e totais após reload |
| **RF-06** Interações | `T02.4` | Registro cronológico com autor e fuso da org |
| **RF-07** Equipes | `T04.1` | Cenário 5: Cadastro, vínculo na mesma org, desativação imediata, transferência preservando histórico |
| **RF-08** Metas | `T04.2` | Cenário 6: Realizado, %, saldo, ranking, projeção marcada como estimativa |
| **RF-09** Agenda e Tarefas | `T05.1` | Cenário 7: Tarefa vencida dinâmica, conclusão com histórico, calendário e filtros |
| **RF-10** Relatórios | `T05.2` | Cenário 6: Totais idênticos ao Dashboard, CSV autorizado e anti-CSV Injection |
| **RF-11** Configurações | `T01.5`, `T05.3` | Org, perfil, tema, reordenação e bloqueio/transferência de etapas |
| **RF-12** Auditoria | `T01.4`, `T05.4` | Logs append-only por escopo, sem senhas/tokens |
| **RN-01** Isolamento | `T01.3`, `T01.4`, `T06.1` | Cenários 2 e 3: Bloqueio cross-org e cross-consultor em todos os recursos |
| **RN-02 a RN-07** Regras de negócio | `T01.2`, `T01.3`, `T02.1`–`T05.3` | Centavos inteiros, UTC/`America/Recife`, atomicidade, arquivamento lógico, etapas e responsabilidade |
| **Responsividade** | `T01.5`, `T06.2` | Cenário 8: Navegação, Kanban e formulários utilizáveis em desktop e mobile |

---

## 4. Definição de Pronto (Definition of Done)

Toda entrega de fase ou tarefa somente será considerada **Pronta** quando atender integralmente a:
1. Código revisado, tipado (`strict: true`), sem `any` injustificado e sem botões ou dados fictícios simulando funcionalidade.
2. Testes unitários e de integração relevantes aprovados (`npm test`).
3. `npm run lint`, `npm run typecheck` e `npm run build` concluídos sem erros.
4. Integração real com banco SQLite, migrations aplicáveis do zero e seed idempotente funcional.
5. Permissões e isolamento validados no backend (não apenas ocultação visual no frontend).
6. Documentação atualizada caso contratos de API, schema ou comandos tenham sido ajustados.
