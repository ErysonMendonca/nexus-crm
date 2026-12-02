# Nexus CRM — Modelagem de Dados e Integridade Multi-Tenant

- **Versão do documento:** 1.0 (Planejamento Inicial)
- **Data:** 02/12/2026
- **SGBD / ORM:** SQLite (modo WAL) + Prisma ORM `6.19.3`
- **Localização prevista no repositório:** `apps/api/prisma/` (`schema.prisma`, `migrations/`, `seed.ts`)
- **Estado:** Aprovado em 02/12/2026 — Migration inicial e seed implementados e verificados

---

## 1. Princípios de Modelagem

1. **Multi-tenancy por `organization_id` obrigatório:** toda tabela de domínio possui `organization_id` obrigatório e indexado como primeiro elemento dos índices compostos.
2. **Integridade entre organizações em duas camadas:**
   - **Camada de banco (SQLite com `PRAGMA foreign_keys = ON`):** tabelas-pai (`users`, `customers`, `pipeline_stages`, `deals`) declaram chave única composta `@@unique([organizationId, id])`. Relacionamentos obrigatórios nas tabelas-filhas utilizam **chave estrangeira composta** `(organization_id, <fk>_id) → pai(organization_id, id)`. Para FKs opcionais (onde o Prisma DSL exige campos igualmente opcionais), aplica-se FK simples no Prisma combinada com restrição/trigger de validação de `organization_id` na migration SQL e checagem transacional na camada de serviço.
   - **Camada de aplicação:** `ActorContext` injeta `organizationId` e `visibleUserIds` em 100% das consultas e mutações.
3. **Sem exclusão irreversível de registros comerciais (RN-05):** `customers`, `deals` e `goals` usam `archived_at`; `users` usa `active`; `deal_history`, `interactions` e `audit_logs` são imutáveis (append-only). Chaves estrangeiras comerciais utilizam `ON DELETE RESTRICT` para impedir perda acidental em cascata.
4. **Precisão monetária e temporal (RN-02 / RN-03):** valores em `INTEGER` representando centavos de BRL (`amount_cents`, `target_cents`); datas em UTC (`DateTime` / ISO-8601).
5. **Chaves primárias não sequenciais:** IDs em `String` usando UUIDv7/CUID2 (opacos, sem vazamento de volume de registros ou enumeração sequencial).
6. **Configuração SQLite na inicialização da conexão:**
   ```sql
   PRAGMA foreign_keys = ON;
   PRAGMA journal_mode = WAL;
   PRAGMA synchronous = NORMAL;
   PRAGMA busy_timeout = 5000;
   ```

---

## 2. Diagrama Entidade-Relacionamento (ER)

```mermaid
erDiagram
    organizations ||--o{ users : "possui"
    organizations ||--o{ sessions : "escopo"
    organizations ||--o{ customers : "possui"
    organizations ||--o{ pipeline_stages : "configura"
    organizations ||--o{ deals : "possui"
    organizations ||--o{ deal_history : "registra"
    organizations ||--o{ interactions : "registra"
    organizations ||--o{ tasks : "possui"
    organizations ||--o{ goals : "define"
    organizations ||--o{ audit_logs : "audita"

    users ||--o{ users : "supervisiona (manager_id)"
    users ||--o{ sessions : "mantem"
    users ||--o{ customers : "responsavel (owner_id)"
    users ||--o{ deals : "responsavel (owner_id)"
    users ||--o{ deal_history : "executa (actor_id)"
    users ||--o{ interactions : "registra (author_id)"
    users ||--o{ tasks : "atribuido (assignee_id)"
    users ||--o{ goals : "meta individual/equipe"
    users ||--o{ audit_logs : "ator (actor_id)"

    customers ||--o{ deals : "origina"
    customers ||--o{ interactions : "recebe"
    customers ||--o{ tasks : "vinculado"

    pipeline_stages ||--o{ deals : "classifica"
    deals ||--o{ deal_history : "rastreia"
    deals ||--o{ interactions : "detalha"
    deals ||--o{ tasks : "aciona"
```

---

## 3. Dicionário de Entidades (11 Tabelas)

### 3.1 `organizations`
Representa cada empresa (tenant) isolada no Nexus CRM.

| Coluna | Tipo | Nulo | Restrições / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | Não | `PK` (CUID2/UUID) | Identificador único da organização |
| `name` | `TEXT` | Não | — | Nome fantasia/razão exibida |
| `slug` | `TEXT` | Não | `UNIQUE` | Identificador legível para evolução SaaS |
| `timezone` | `TEXT` | Não | Default `'America/Recife'` | Fuso IANA para filtros e exibição |
| `currency` | `TEXT` | Não | Default `'BRL'` | Moeda padrão |
| `created_at` | `DATETIME` | Não | Default `now()` (UTC) | Data de criação |
| `updated_at` | `DATETIME` | Não | `@updatedAt` (UTC) | Data de atualização |

### 3.2 `users`
Usuários autenticáveis vinculados a exatamente uma organização.

| Coluna | Tipo | Nulo | Restrições / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | Não | `PK` | Identificador único |
| `organization_id` | `TEXT` | Não | `FK → organizations(id)` `RESTRICT` | Organização do usuário |
| `manager_id` | `TEXT` | Sim | `FK → users(id)` `RESTRICT` + check mesma org | Gerente supervisor (para `CONSULTANT`) |
| `name` | `TEXT` | Não | — | Nome completo |
| `email` | `TEXT` | Não | `UNIQUE` (normalizado lowercase) *(ver Decisão D1)* | E-mail de acesso |
| `password_hash` | `TEXT` | Não | Argon2id (nunca retornado em API) | Hash seguro da senha |
| `role` | `TEXT` | Não | Enum: `ADMIN`, `MANAGER`, `CONSULTANT` | Perfil de autorização |
| `active` | `BOOLEAN` | Não | Default `true` | Conta ativa; `false` bloqueia acesso imediatamente |
| `token_version` | `INTEGER` | Não | Default `1` | Incrementado na troca de senha para invalidar JWTs |
| `theme_preference` | `TEXT` | Não | Default `'dark'` (`dark` \| `light` \| `system`) | Preferência visual persistida |
| `last_login_at` | `DATETIME` | Sim | UTC | Último login bem-sucedido |
| `created_at` | `DATETIME` | Não | Default `now()` | Criação |
| `updated_at` | `DATETIME` | Não | `@updatedAt` | Atualização |

- **Chave única de suporte multi-tenant:** `UNIQUE (organization_id, id)`.

### 3.3 `sessions` *(acréscimo arquitetural para revogação sem Redis)*
Controla refresh tokens opacos e revogação imediata de sessões no SQLite.

| Coluna | Tipo | Nulo | Restrições / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | Não | `PK` | Identificador da sessão (`sid` no JWT) |
| `organization_id` | `TEXT` | Não | `FK composta (organization_id, user_id) → users` | Tenant da sessão |
| `user_id` | `TEXT` | Não | `FK composta → users` `CASCADE` | Usuário titular |
| `refresh_token_hash` | `TEXT` | Não | `UNIQUE` (SHA-256 hex) | Hash do refresh token atual |
| `user_agent` | `TEXT` | Sim | — | Metadado sanitizado do navegador |
| `ip_address` | `TEXT` | Sim | — | IP de origem |
| `expires_at` | `DATETIME` | Não | UTC (`created_at + 7d`) | Expiração absoluta |
| `revoked_at` | `DATETIME` | Sim | UTC | Preenchido no logout, rotação ou desativação |
| `created_at` | `DATETIME` | Não | Default `now()` | Criação |

### 3.4 `customers`
Base de leads e clientes da organização.

| Coluna | Tipo | Nulo | Restrições / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | Não | `PK` | Identificador único |
| `organization_id` | `TEXT` | Não | `FK → organizations(id)` `RESTRICT` | Organização |
| `owner_id` | `TEXT` | Não | `FK composta (organization_id, owner_id) → users(organization_id, id)` | Consultor/gerente responsável |
| `name` | `TEXT` | Não | — | Nome do contato principal |
| `company_name` | `TEXT` | Sim | — | Empresa do cliente (opcional, comum em PMEs) |
| `email` | `TEXT` | Sim | Normalizado lowercase; único entre ativos da org *(ver D2)* | E-mail comercial |
| `phone` | `TEXT` | Sim | — | Telefone/contato |
| `classification` | `TEXT` | Não | Enum: `LEAD`, `PROSPECT`, `ACTIVE`, `VIP`, `INACTIVE` (Default `LEAD`) | Classificação comercial |
| `notes` | `TEXT` | Sim | — | Observações gerais |
| `archived_at` | `DATETIME` | Sim | UTC (`NULL` = cliente ativo) | Arquivamento lógico |
| `created_at` | `DATETIME` | Não | Default `now()` | Criação |
| `updated_at` | `DATETIME` | Não | `@updatedAt` | Atualização |

- **Chave única de suporte multi-tenant:** `UNIQUE (organization_id, id)`.
- **Índice único parcial (via migration SQL):**
  ```sql
  CREATE UNIQUE INDEX customers_org_active_email_ux
  ON customers (organization_id, lower(email))
  WHERE email IS NOT NULL AND archived_at IS NULL;
  ```

### 3.5 `pipeline_stages`
Etapas configuráveis do funil de vendas por organização.

| Coluna | Tipo | Nulo | Restrições / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | Não | `PK` | Identificador único |
| `organization_id` | `TEXT` | Não | `FK → organizations(id)` `RESTRICT` | Organização |
| `name` | `TEXT` | Não | `UNIQUE (organization_id, name)` | Nome da etapa (ex.: `Proposta`) |
| `position` | `INTEGER` | Não | `>= 0` (reordenação atômica) | Ordem no Kanban |
| `color` | `TEXT` | Não | Hex `#RRGGBB` | Cor visual da coluna |
| `type` | `TEXT` | Não | Enum: `OPEN`, `WON`, `LOST` | Semântica para indicadores e regras |
| `is_default` | `BOOLEAN` | Não | Default `false` | Etapa inicial sugerida para novos negócios |
| `created_at` | `DATETIME` | Não | Default `now()` | Criação |
| `updated_at` | `DATETIME` | Não | `@updatedAt` | Atualização |

- **Chave única de suporte multi-tenant:** `UNIQUE (organization_id, id)`.
- **Etapas iniciais criadas por organização:** `Novo lead` (`OPEN`, default), `Contato` (`OPEN`), `Qualificado` (`OPEN`), `Proposta` (`OPEN`), `Negociação` (`OPEN`), `Ganho` (`WON`), `Perdido` (`LOST`).

### 3.6 `deals`
Oportunidades comerciais no funil.

| Coluna | Tipo | Nulo | Restrições / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | Não | `PK` | Identificador único |
| `organization_id` | `TEXT` | Não | `FK → organizations(id)` `RESTRICT` | Organização |
| `customer_id` | `TEXT` | Não | `FK composta (organization_id, customer_id) → customers` `RESTRICT` | Cliente vinculado |
| `owner_id` | `TEXT` | Não | `FK composta (organization_id, owner_id) → users` `RESTRICT` | Responsável atual |
| `stage_id` | `TEXT` | Não | `FK composta (organization_id, stage_id) → pipeline_stages` `RESTRICT` | Etapa atual no funil |
| `title` | `TEXT` | Não | — | Título do negócio |
| `amount_cents` | `INTEGER` | Não | `CHECK (amount_cents >= 0)` | Valor estimado/fechado em centavos BRL |
| `priority` | `TEXT` | Não | Enum: `LOW`, `MEDIUM`, `HIGH`, `URGENT` (Default `MEDIUM`) | Prioridade |
| `expected_close_at` | `DATETIME` | Sim | UTC | Previsão de fechamento |
| `closed_at` | `DATETIME` | Sim | UTC | Preenchido ao entrar em `WON`/`LOST`; limpo ao reabrir |
| `loss_reason` | `TEXT` | Sim | Obrigatório quando etapa é `LOST` | Motivo da perda |
| `archived_at` | `DATETIME` | Sim | UTC | Arquivamento lógico |
| `created_at` | `DATETIME` | Não | Default `now()` | Criação |
| `updated_at` | `DATETIME` | Não | `@updatedAt` | Atualização |

- **Chave única de suporte multi-tenant:** `UNIQUE (organization_id, id)`.

### 3.7 `deal_history`
Linha do tempo imutável de movimentações de etapa, reaberturas e transferências de responsável.

| Coluna | Tipo | Nulo | Restrições / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | Não | `PK` | Identificador único |
| `organization_id` | `TEXT` | Não | `FK → organizations(id)` `RESTRICT` | Organização |
| `deal_id` | `TEXT` | Não | `FK composta (organization_id, deal_id) → deals` `RESTRICT` | Negócio |
| `actor_id` | `TEXT` | Não | `FK composta (organization_id, actor_id) → users` `RESTRICT` | Usuário que executou a ação |
| `event_type` | `TEXT` | Não | Enum: `CREATED`, `STAGE_CHANGED`, `REOPENED`, `OWNER_CHANGED`, `ARCHIVED`, `RESTORED` | Tipo do evento |
| `from_stage_id` | `TEXT` | Sim | `FK → pipeline_stages(id)` + check mesma org | Etapa anterior |
| `to_stage_id` | `TEXT` | Sim | `FK → pipeline_stages(id)` + check mesma org | Nova etapa |
| `from_owner_id` | `TEXT` | Sim | `FK → users(id)` + check mesma org | Responsável anterior (em transferências) |
| `to_owner_id` | `TEXT` | Sim | `FK → users(id)` + check mesma org | Novo responsável (em transferências) |
| `note` | `TEXT` | Sim | — | Observação ou motivo registrado |
| `created_at` | `DATETIME` | Não | Default `now()` (UTC) | Instante do evento |

### 3.8 `interactions`
Registro cronológico de contatos, reuniões e notas com o cliente/oportunidade.

| Coluna | Tipo | Nulo | Restrições / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | Não | `PK` | Identificador único |
| `organization_id` | `TEXT` | Não | `FK → organizations(id)` `RESTRICT` | Organização |
| `customer_id` | `TEXT` | Não | `FK composta (organization_id, customer_id) → customers` `RESTRICT` | Cliente |
| `deal_id` | `TEXT` | Sim | `FK → deals(id)` + check mesma org e mesmo cliente | Oportunidade (opcional) |
| `author_id` | `TEXT` | Não | `FK composta (organization_id, author_id) → users` `RESTRICT` | Autor da interação |
| `type` | `TEXT` | Não | Enum: `CALL`, `MEETING`, `EMAIL`, `MESSAGE`, `NOTE` | Canal/tipo (registro manual, sem integração WhatsApp) |
| `content` | `TEXT` | Não | — | Conteúdo da interação |
| `occurred_at` | `DATETIME` | Não | Default `now()` (UTC) | Data/hora do ocorrido |
| `created_at` | `DATETIME` | Não | Default `now()` (UTC) | Data/hora do registro |

### 3.9 `tasks`
Agenda comercial: tarefas, follow-ups, reuniões e lembretes internos.

| Coluna | Tipo | Nulo | Restrições / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | Não | `PK` | Identificador único |
| `organization_id` | `TEXT` | Não | `FK → organizations(id)` `RESTRICT` | Organização |
| `assignee_id` | `TEXT` | Não | `FK composta (organization_id, assignee_id) → users` `RESTRICT` | Responsável pela execução |
| `created_by_id` | `TEXT` | Não | `FK composta (organization_id, created_by_id) → users` `RESTRICT` | Quem criou a tarefa |
| `customer_id` | `TEXT` | Sim | `FK → customers(id)` + check mesma org | Cliente vinculado (opcional) |
| `deal_id` | `TEXT` | Sim | `FK → deals(id)` + check mesma org | Negócio vinculado (opcional) |
| `title` | `TEXT` | Não | — | Título da atividade |
| `description` | `TEXT` | Sim | — | Detalhes |
| `type` | `TEXT` | Não | Enum: `TASK`, `FOLLOW_UP`, `MEETING`, `REMINDER` | Tipo na agenda |
| `due_at` | `DATETIME` | Não | UTC | Prazo / horário agendado |
| `priority` | `TEXT` | Não | Enum: `LOW`, `MEDIUM`, `HIGH`, `URGENT` | Prioridade |
| `status` | `TEXT` | Não | Enum: `PENDING`, `IN_PROGRESS`, `COMPLETED`, `CANCELED` | Situação |
| `completed_at` | `DATETIME` | Sim | UTC | Instante de conclusão |
| `created_at` | `DATETIME` | Não | Default `now()` | Criação |
| `updated_at` | `DATETIME` | Não | `@updatedAt` | Atualização |

### 3.10 `goals`
Metas comerciais individuais, por equipe (vinculada ao gerente) ou organizacionais.

| Coluna | Tipo | Nulo | Restrições / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | Não | `PK` | Identificador único |
| `organization_id` | `TEXT` | Não | `FK → organizations(id)` `RESTRICT` | Organização |
| `scope` | `TEXT` | Não | Enum: `INDIVIDUAL`, `TEAM`, `ORGANIZATION` | Abrangência da meta |
| `user_id` | `TEXT` | Sim | `FK → users(id)` + check mesma org (obrigatório se `INDIVIDUAL`, nulo nos demais) | Usuário alvo da meta individual |
| `manager_id` | `TEXT` | Sim | `FK → users(id)` + check mesma org (obrigatório se `TEAM`, nulo nos demais) | Gerente da equipe alvo |
| `period_start` | `DATETIME` | Não | UTC (início do período no fuso da org) | Início do período |
| `period_end` | `DATETIME` | Não | UTC (`CHECK (period_end >= period_start)`) | Fim do período |
| `target_cents` | `INTEGER` | Não | `CHECK (target_cents > 0)` | Meta em centavos BRL |
| `archived_at` | `DATETIME` | Sim | UTC | Arquivamento lógico |
| `created_at` | `DATETIME` | Não | Default `now()` | Criação |
| `updated_at` | `DATETIME` | Não | `@updatedAt` | Atualização |

### 3.11 `audit_logs`
Trilha de auditoria append-only com metadados estritamente sanitizados.

| Coluna | Tipo | Nulo | Restrições / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | Não | `PK` | Identificador único |
| `organization_id` | `TEXT` | Não | `FK → organizations(id)` `RESTRICT` | Organização |
| `actor_id` | `TEXT` | Não | `FK composta (organization_id, actor_id) → users` `RESTRICT` | Usuário autor da ação |
| `entity_type` | `TEXT` | Não | Enum: `AUTH`, `ORGANIZATION`, `USER`, `CUSTOMER`, `DEAL`, `PIPELINE_STAGE`, `INTERACTION`, `TASK`, `GOAL`, `REPORT` | Entidade afetada |
| `entity_id` | `TEXT` | Não | — | ID do recurso afetado |
| `action` | `TEXT` | Não | Ex.: `DEAL_MOVED`, `CUSTOMER_TRANSFERRED`, `USER_DEACTIVATED`, `REPORT_EXPORTED` | Ação executada |
| `metadata_json` | `TEXT` | Não | JSON serializado filtrado por allowlist (zero senhas/tokens) | Contexto seguro (antes/depois resumido) |
| `ip_address` | `TEXT` | Sim | — | IP da requisição |
| `created_at` | `DATETIME` | Não | Default `now()` (UTC) | Instante do registro |

---

## 4. Estratégia de Índices por Padrão de Consulta

| Tabela | Índice Composto | Consulta Atendida |
| :--- | :--- | :--- |
| `users` | `(organization_id, manager_id, active)` | Resolver membros da equipe de um gerente (`visibleUserIds`) e dropdowns de atribuição |
| `users` | `(organization_id, role, active)` | Listagem de usuários/equipes por perfil |
| `sessions` | `(user_id, revoked_at, expires_at)` | Revogação em lote ao trocar senha ou desativar conta |
| `customers` | `(organization_id, archived_at, owner_id, created_at DESC)` | Listagem paginada de clientes filtrada por escopo |
| `customers` | `(organization_id, archived_at, classification)` | Filtros por classificação e KPI de clientes ativos |
| `pipeline_stages` | `(organization_id, position)` | Ordenação das colunas do Kanban |
| `deals` | `(organization_id, archived_at, stage_id, owner_id)` | Carregamento do Kanban e cálculo de Pipeline aberto |
| `deals` | `(organization_id, archived_at, closed_at, owner_id)` | Agregações de Vendas ganhas, Conversão, Dashboard, Metas e Relatórios por período |
| `deals` | `(organization_id, customer_id, archived_at)` | Oportunidades vinculadas na tela de detalhes do Cliente |
| `deal_history` | `(organization_id, deal_id, created_at DESC)` | Linha do tempo cronológica da oportunidade |
| `interactions` | `(organization_id, customer_id, occurred_at DESC)` | Histórico cronológico na ficha do cliente |
| `interactions` | `(organization_id, deal_id, occurred_at DESC)` | Interações vinculadas à oportunidade |
| `tasks` | `(organization_id, assignee_id, status, due_at)` | Pendências, tarefas vencidas e calendário por responsável |
| `tasks` | `(organization_id, due_at, status)` | Visão de agenda da equipe/organização por intervalo de datas |
| `goals` | `(organization_id, archived_at, scope, period_start, period_end)` | Apuração de metas vigentes e ranking |
| `audit_logs` | `(organization_id, created_at DESC)` | Feed principal de auditoria paginado |
| `audit_logs` | `(organization_id, entity_type, entity_id, created_at DESC)` | Histórico auditável contextual por entidade |
| `audit_logs` | `(organization_id, actor_id, created_at DESC)` | Filtro de auditoria por equipe/consultor |

---

## 5. Plano de Seed Fictício (Demonstração e Testes)

O script `apps/api/prisma/seed.ts` será idempotente e criará **exclusivamente dados fictícios** distribuídos em **duas organizações distintas** (essencial para demonstrar e testar isolamento multi-tenant):

1. **Organização Principal — `Horizonte Soluções Comerciais Ltda` (slug: `horizonte-demo`, fuso: `America/Recife`):**
   - **1 Administrador:** `admin@horizonte.demo`
   - **2 Gerentes:** `gerente.norte@horizonte.demo` (equipe de 2 consultores) e `gerente.sul@horizonte.demo` (equipe de 2 consultores)
   - **4 Consultores ativos + 1 Consultor inativo** (para demonstrar bloqueio de conta desativada)
   - **7 Etapas padrão** (`Novo lead` → `Contato` → `Qualificado` → `Proposta` → `Negociação` → `Ganho` / `Perdido`)
   - **~18 Clientes fictícios** distribuídos entre equipes e classificações (`LEAD`, `PROSPECT`, `ACTIVE`, `VIP`), incluindo 2 arquivados
   - **~25 Oportunidades fictícias** espalhadas pelas etapas (abertas, ganhas nos últimos 3 meses para alimentar gráficos de evolução, perdidas com `loss_reason` realistas) + `deal_history` coerente
   - **~30 Interações** e **~16 Tarefas** (pendentes, vencidas, concluídas e futuras para o calendário)
   - **Metas do mês vigente** (1 organizacional, 2 de equipe, 4 individuais) + logs de auditoria iniciais
2. **Organização Secundária — `Vertice Servicos Digitais Ltda` (slug: `vertice-demo`):**
   - **1 Administrador + 1 Consultor**, 3 clientes e 3 oportunidades fictícias — usada especificamente para provar nos testes automatizados que nenhum usuário da `Horizonte` consegue ler ou alterar registros da `Vertice` (e vice-versa).

> As senhas de demonstração do seed serão documentadas exclusivamente no `README.md` local para uso em ambiente de desenvolvimento e portfólio, geradas em runtime com Argon2id (nunca credenciais reais).

---

## 6. Caminho de Evolução Futura (SQLite → PostgreSQL)

A modelagem foi desenhada para migração direta ao **PostgreSQL** em ambiente SaaS futuro sem reescrever regras de negócio:
- Todos os tipos utilizados (`TEXT`, `INTEGER`, `BOOLEAN`, `DATETIME`) mapeiam 1:1 para PostgreSQL.
- As chaves estrangeiras compostas `(organization_id, id)` e índices compostos funcionam de forma idêntica no PostgreSQL (podendo inclusive evoluir para Row-Level Security — RLS — como camada extra).
- Bastará atualizar o `provider` no `schema.prisma`, regenerar migrations PostgreSQL e ajustar `DATABASE_URL`.
