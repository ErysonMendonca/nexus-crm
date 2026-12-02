# Nexus CRM — Arquitetura Técnica, Autenticação e Contratos de API

- **Versão do documento:** 1.0 (Planejamento Inicial)
- **Data:** 02/12/2026
- **Base de referência:** `PROJECT NEXUS CRM | MASTER SPECIFICATION v1.0`
- **Estado:** Aprovado em 02/12/2026 — Fase 01 implementada e verificada

---

## 1. Diagnóstico do Ambiente Local e Compatibilidade da Stack

### Inventário do Ambiente Inspecionado (`02/12/2026`)
| Componente | Resultado Observado | Impacto Arquitetural |
| :--- | :--- | :--- |
| **Diretório de trabalho** | `C:\Users\User\Desktop\dev\nexus-crm` (vazio, sem `.git`) | Inicialização limpa; requer `git init` e ajuste de `git config user.name` (atualmente `DESKTOP-82S5Q5U\User`). |
| **Sistema Operacional** | Windows 10 Home Single Language (Build 19045, 64-bit) | Scripts npm devem ser compatíveis com PowerShell/Windows (evitar sintaxe POSIX como `VAR=1 cmd`). |
| **CPU / Memória / Disco** | Intel Core i3-7100U (2 cores / 4 threads); 11,87 GB RAM total com **~667 MB livres** no momento da inspeção; 25,26 GB livres em `C:` | Confirma na prática a restrição de baixa memória disponível (meta de referência 4 GB). Exige processos leves, sem Docker/Redis e com heap limitado (`--max-old-space-size`). |
| **Node.js / npm** | `Node.js v24.13.0` / `npm 11.6.2` | Suporta workspaces nativos e ESM moderno; exige atenção a dependências nativas C++ que possam não ter binário pré-compilado para Node 24. |
| **Git / GitHub CLI** | `git 2.53.0.windows.1` / `gh 2.93.0` | Fluxo completo de versionamento e publicação disponível. |
| **Ferramentas de compilação C++** | `cl.exe` / Visual Studio Build Tools **NÃO encontrados**; Python 3.14 instalado | **Risco crítico mitigado:** evitar pacotes que dependam de `node-gyp` local (`better-sqlite3` sem prebuild ou `argon2` compilado na hora). Priorizar binários pré-compilados ou JS puro. |

### Matriz de Versões Verificadas e Estratégia de Pinning

Durante a verificação no registro `npm`, foram identificadas incompatibilidades reais caso pacotes sejam instalados sem fixação de faixa (`@latest`):

| Pacote | Última no npm (`latest`) | Faixa Recomendada (Pinned) | Justificativa Técnica |
| :--- | :--- | :--- | :--- |
| `prisma` / `@prisma/client` | `8.0.0-rc.36` / `7.10.1` | **`6.19.3` (fixa `6.19.x`)** | `prisma@latest` aponta para um RC (`8.0.0-rc.36`) divergente de `@prisma/client@7.10.1`. Já o Prisma 7 exige driver adapter externo (`better-sqlite3`), arriscado sem VS Build Tools no Windows. O **Prisma 6.19.3** traz engine SQLite pré-compilada para Windows, suporta `node >= 18.18` e elimina compilação C++. |
| `typescript` | `7.0.2` | **`~5.9.3`** | `typescript-eslint@8.74.0` exige `typescript >=4.8.4 <6.1.0`. Fixar `~5.9.3` evita conflito de peer dependencies em todo o monorepo. |
| `@node-rs/argon2` | `2.2.2` | **`^2.2.2`** | Fornece Argon2id real com binário N-API pré-compilado (`@node-rs/argon2-win32-x64-msvc`), sem `node-gyp`. Fallback seguro em JS puro: `bcryptjs@^3.0.3`. |
| `fastify` + plugins | `5.12.8` | `fastify@^5.12.8`, `@fastify/jwt@^10.2.9`, `@fastify/cookie@^11.1.5`, `@fastify/cors@^11.4.3`, `@fastify/helmet@^13.2.0`, `@fastify/rate-limit@^11.3.0` | Linha Fastify 5 totalmente alinhada e leve em RAM. |
| `zod` + `fastify-type-provider-zod` | `4.6.7` / `7.0.0` | `zod@^4.6.7`, `fastify-type-provider-zod@^7.0.0` | Compatível com Fastify 5 e `@hookform/resolvers@^7.0.10`, permitindo compartilhar os mesmos schemas entre API e Web via `packages/shared`. |
| `react` / `react-dom` | `19.3.1` | **`^19.3.1`** | Suportado por `recharts@^3.11.3`, `lucide-react@^1.85.0`, `@dnd-kit/core@^6.3.1`, `@dnd-kit/sortable@^10.0.0`, `react-router-dom@^7.18.7`, `@tanstack/react-query@^5.108.4` e `react-hook-form@^7.92.0`. |
| `vite` / `tailwindcss` | `8.4.1` / `4.3.5` | `vite@^8.4.1`, `@vitejs/plugin-react@^6.3.0`, `tailwindcss@^4.3.5`, `@tailwindcss/vite@^4.3.5` | Vite 8 (Rolldown/Oxc) reduz uso de memória e tempo de build em CPU dual-core; Tailwind v4 com `@tailwindcss/vite` dispensa PostCSS pesado. |
| `vitest` / `eslint` / `prettier` | `5.1.2` / `10.16.0` / `3.10.1` | `vitest@^5.1.2`, `eslint@^9.39.5`, `typescript-eslint@^8.74.0`, `eslint-plugin-react-hooks@^7.1.1`, `prettier@^3.10.1` | Vitest 5 compatível com Vite 8 e Node 24; ESLint 9 LTS (`maintenance`) garante estabilidade máxima com ecossistema de plugins. |
| `tsx` | `4.23.15` | **`^4.23.15`** | Execução direta de TypeScript para `dev` da API e scripts de `seed`. |

---

## 2. Arquitetura do Monorepo e Separação por Domínio

Monorepo **npm workspaces** com três pacotes cooperantes, sem ferramentas pesadas de build orchestration (como Turborepo/Nx) para manter baixo consumo de memória:

```text
nexus-crm/
├── apps/
│   ├── web/                          # SPA React + TypeScript + Vite + Tailwind + shadcn/ui
│   │   ├── public/
│   │   └── src/
│   │       ├── components/           # Componentes reutilizáveis (ui/, feedback/, layout/, forms/)
│   │       ├── features/             # Módulos por domínio (auth, dashboard, customers, deals,
│   │       │                         #   pipeline, teams, goals, tasks, reports, settings, audit)
│   │       ├── hooks/                # Hooks transversais (useTheme, useDebounce, useAuth, usePermissions)
│   │       ├── layouts/              # AuthLayout, AppShellLayout (sidebar responsiva + topbar)
│   │       ├── lib/                  # apiClient (fetch + CSRF + refresh), formatters (BRL/datas)
│   │       ├── pages/                # Páginas de rota compondo features
│   │       ├── routes/               # Router + ProtectedRoute + RoleGuard
│   │       └── styles/               # Tokens CSS do Design System (temas dark e light)
│   └── api/                          # API REST Node.js + Fastify + Prisma + SQLite
│       ├── prisma/                   # schema.prisma, migrations/, seed.ts
│       └── src/
│           ├── config/               # Validação Zod das variáveis de ambiente (env.ts)
│           ├── plugins/              # prisma.ts, security.ts (helmet, cors, cookie, rate-limit, jwt)
│           ├── middleware/           # authenticate.ts, csrf.ts, authorize.ts, errorHandler.ts
│           ├── shared/               # scope.ts (isolamento multi-tenant/equipe), money.ts, dates.ts, csv.ts
│           ├── modules/              # Domínios isolados (routes, controller, service, repository, schemas)
│           │   ├── auth/
│           │   ├── organizations/
│           │   ├── users/
│           │   ├── customers/
│           │   ├── pipeline/
│           │   ├── deals/
│           │   ├── interactions/
│           │   ├── tasks/
│           │   ├── goals/
│           │   ├── reports/          # Inclui metrics.service.ts (fonte única Dashboard + Relatórios + Metas)
│           │   └── audit/
│           ├── app.ts                # Factory buildApp() testável via fastify.inject() sem abrir porta
│           └── server.ts             # Entrypoint HTTP (127.0.0.1:3333)
├── packages/
│   └── shared/                       # Contratos compartilhados (@nexus/shared)
│       └── src/
│           ├── enums/                # Roles, StageType, DealPriority, TaskStatus, GoalScope, etc.
│           ├── schemas/              # Schemas Zod de entrada/saída compartilhados entre Web e API
│           ├── types/                # DTOs de API, envelopes de paginação e erro
│           └── utils/                # Utilitários puros (formatação centavos, validações comuns)
├── docs/                             # PROJECT_SCOPE.md, ARCHITECTURE.md, DATABASE.md, ROADMAP.md
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

### Fluxo de Uma Requisição Protegida (Camadas)

```mermaid
flowchart LR
    Web["Web App (React + TanStack Query)"] -->|"Cookie HttpOnly + X-CSRF-Token"| Proxy["Vite Proxy / Fastify HTTP"]
    Proxy --> Sec["Helmet + CORS + RateLimit"]
    Sec --> Auth["Auth Middleware (JWT + Session/Active Check no SQLite)"]
    Auth --> CSRF["CSRF Middleware (Origin + Double Submit)"]
    CSRF --> Zod["Zod Validation (fastify-type-provider-zod)"]
    Zod --> RBAC["Authorize + Tenant/Team Scope Resolver"]
    RBAC --> Service["Domain Service (Regras de Negócio + $transaction)"]
    Service --> Prisma["Prisma ORM (SQLite WAL + Composite FKs)"]
    Service --> Audit["Audit Service (Append-only Sanitized Log)"]
```

---

## 3. Estratégia de Autenticação, Sessão e Autorização

### Modelo Adotado: Cookies `HttpOnly` (Access JWT + Refresh Opaco Revogável em SQLite)

Escolhido por eliminar exposição de tokens em `localStorage` (mitigando XSS), dispensar Redis e garantir revogação imediata:

1. **Hash de Senhas:** `@node-rs/argon2` (algoritmo **Argon2id**) com parâmetros calibrados para máquinas de 4 GB RAM conforme mínimo OWASP:
   - `memoryCost`: `19456` KiB (~19 MiB)
   - `timeCost`: `2` iterações
   - `parallelism`: `1`
   - Verificação contra hash fictício constante quando o e-mail não existir, evitando enumeração por tempo de resposta.
   - Política de senha mínima: 8 a 128 caracteres, exigindo ao menos 1 letra e 1 número (validada via Zod no cadastro e na alteração).
2. **Access Token (Cookie `nexus_access`):**
   - JWT assinado com `HS256` (`JWT_ACCESS_SECRET` ≥ 32 bytes em `.env`).
   - Expiração curta: **15 minutos**.
   - Claims mínimas: `{ sub: userId, sid: sessionId, tv: tokenVersion }`. **Não** confia em `role` ou `organizationId` em cache sem validação — a cada requisição protegida, o middleware consulta por chave primária `sessions` + `users` no SQLite local (< 0,2 ms em disco local), garantindo:
     - Bloqueio imediato se `session.revoked_at !== null` ou `session.expires_at < now`.
     - Bloqueio imediato se `user.active === false`.
     - Invalidação imediata após alteração de senha (`user.token_version !== jwt.tv`).
     - Atualização imediata de `role`, `manager_id` e `organization_id` diretamente do banco.
   - Flags do cookie: `HttpOnly; Path=/api; SameSite=Lax; Secure` (quando `NODE_ENV=production` / HTTPS).
3. **Refresh Token (Cookie `nexus_refresh`):**
   - Token opaco aleatório de 32 bytes (`crypto.randomBytes(32).toString('base64url')`).
   - Persistido na tabela `sessions` **apenas como hash SHA-256** (`refresh_token_hash`), nunca em texto puro.
   - Expiração: **7 dias**.
   - Flags do cookie: `HttpOnly; Path=/api/v1/auth; SameSite=Lax; Secure` (em prod).
   - **Rotação no `POST /auth/refresh`:** gera novo refresh token, revoga o anterior e emite novo access token. Reutilização de token já revogado revoga todas as sessões daquele usuário (detecção de roubo).
4. **Proteção CSRF (Defesa em Profundidade):**
   - Em desenvolvimento, o `vite.config.ts` faz proxy de `/api` para `http://127.0.0.1:3333` (mesma origem no navegador).
   - Todas as rotas mutáveis (`POST`, `PATCH`, `PUT`, `DELETE`, exceto `/auth/login` onde ainda valida `Origin`) validam:
     1. Cabeçalho `Origin` (ou `Referer`) pertencente à allowlist `CORS_ORIGIN`.
     2. **Double-Submit Cookie:** no login/refresh, a API define o cookie `nexus_csrf` (`HttpOnly=false; SameSite=Lax`) com token aleatório; o cliente envia `X-CSRF-Token` com o mesmo valor e o middleware compara em tempo constante (`crypto.timingSafeEqual`).
5. **Rate Limiting (In-Memory via `@fastify/rate-limit`, sem Redis):**
   - Global: `120 req/min` por IP.
   - `POST /api/v1/auth/login`: `5 tentativas / 15 min` por chave composta `IP + email normalizado`.
   - `POST /api/v1/auth/change-password`: `5 tentativas / 15 min` por `userId`.
   - `GET /api/v1/reports/sales/export`: `15 req/min` por `userId`.
6. **Resolução Centralizada de Escopo (`src/shared/scope.ts`):**
   - Toda consulta de negócio recebe um `ActorContext`:
     ```ts
     interface ActorContext {
       userId: string;
       organizationId: string;
       role: 'ADMIN' | 'MANAGER' | 'CONSULTANT';
       visibleUserIds: string[] | null; // null = toda organização (ADMIN); array = equipe (MANAGER) ou [userId] (CONSULTANT)
     }
     ```
   - Helpers obrigatórios (`customerWhereScope(actor)`, `dealWhereScope(actor)`, `taskWhereScope(actor)`) garantem que nenhum service esqueça o filtro de `organizationId` ou `ownerId`/`assigneeId`.

---

## 4. Contratos da API REST (`/api/v1`)

### Convenções Globais
- **Content-Type:** `application/json; charset=utf-8` (exceto exportação CSV: `text/csv; charset=utf-8`).
- **Envelope de Sucesso (item único):**
  ```json
  { "data": { "id": "usr_01...", "name": "Ana Lima" } }
  ```
- **Envelope de Sucesso (lista paginada):**
  ```json
  {
    "data": [ ... ],
    "meta": { "page": 1, "pageSize": 20, "total": 45, "totalPages": 3 }
  }
  ```
- **Envelope de Erro Padronizado:**
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Os dados informados são inválidos.",
      "details": [
        { "field": "amountCents", "message": "O valor não pode ser negativo." }
      ],
      "requestId": "req-7c2f9a10"
    }
  }
  ```
- **Códigos HTTP:**
  - `200 OK`, `201 Created`, `204 No Content`
  - `400 Bad Request` (JSON malformado ou sintaxe inválida)
  - `401 Unauthorized` (ausência de sessão, expirada, revogada ou credenciais inválidas)
  - `403 Forbidden` (perfil sem permissão para a ação ou CSRF inválido)
  - `404 Not Found` (recurso inexistente **ou** pertencente a outra organização / fora do escopo do usuário)
  - `409 Conflict` (e-mail duplicado, tentativa de excluir etapa com negócios vinculados, meta conflitante)
  - `422 Unprocessable Entity` (erro de validação Zod ou regra de transição, ex.: perda sem motivo)
  - `429 Too Many Requests` (rate limit excedido)
  - `500 Internal Server Error` (erro inesperado sem vazamento de stack trace)

### Catálogo Completo de Rotas (`/api/v1`)

#### 4.1 Saúde e Autenticação
| Método | Rota | Perfil | Entrada (Resumo) | Saída / Status |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | Público | — | `200` `{ status: "ok", db: "up", timestamp }` |
| `POST` | `/auth/login` | Público | `{ email, password }` | `200` `{ data: { user, organization } }` + cookies `nexus_access`, `nexus_refresh`, `nexus_csrf` |
| `POST` | `/auth/refresh` | Cookie refresh | — | `200` `{ data: { refreshed: true } }` + novos cookies rotacionados |
| `POST` | `/auth/logout` | Autenticado | — | `204` revoga sessão no banco e limpa cookies |
| `GET` | `/auth/me` | Autenticado | — | `200` `{ data: { user, organization, permissions } }` |
| `POST` | `/auth/change-password` | Autenticado | `{ currentPassword, newPassword }` | `200` `{ data: { updated: true } }` (incrementa `token_version`, revoga outras sessões) |
| `PATCH` | `/auth/preferences` | Autenticado | `{ name?, themePreference? }` | `200` `{ data: user }` |

#### 4.2 Organização e Configurações
| Método | Rota | Perfil | Entrada (Resumo) | Saída / Status |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/organization` | Autenticado | — | `200` `{ data: organization }` |
| `PATCH` | `/organization` | `ADMIN` | `{ name?, timezone? }` | `200` `{ data: organization }` + audit log |

#### 4.3 Usuários e Equipes
| Método | Rota | Perfil | Entrada (Resumo) | Saída / Status |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/users` | `ADMIN`, `MANAGER` | Query: `role?, active?, search?, page?, pageSize?` | `200` lista paginada no escopo (sem `passwordHash`) |
| `POST` | `/users` | `ADMIN` | `{ name, email, password, role, managerId? }` | `201` `{ data: user }` (`409` se e-mail existir; `422` se `managerId` inválido/outra org) |
| `GET` | `/users/:id` | `ADMIN`, `MANAGER` (equipe) | — | `200` `{ data: { user, metrics } }` |
| `PATCH` | `/users/:id` | `ADMIN` | `{ name?, role?, managerId?, active? }` | `200` `{ data: user }` (desativação revoga sessões imediatamente) |
| `GET` | `/teams` | `ADMIN`, `MANAGER` | Query: `periodStart?, periodEnd?` | `200` `{ data: teams[] }` com gerentes, consultores vinculados e indicadores individuais |

#### 4.4 Clientes e Interações
| Método | Rota | Perfil | Entrada (Resumo) | Saída / Status |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/customers` | Todos (escopo) | Query: `search?, classification?, ownerId?, archived?, page?, pageSize?, sortBy?, sortDir?` | `200` lista paginada com contagem de negócios |
| `POST` | `/customers` | Todos (escopo) | `{ name, companyName?, email?, phone?, classification?, notes?, ownerId? }` | `201` `{ data: customer }` (`409` se e-mail ativo duplicado na org) |
| `GET` | `/customers/:id` | Todos (escopo) | — | `200` `{ data: { customer, deals, recentInteractions, pendingTasksCount } }` |
| `PATCH` | `/customers/:id` | Todos (escopo) | `{ name?, companyName?, email?, phone?, classification?, notes? }` | `200` `{ data: customer }` |
| `POST` | `/customers/:id/archive` | Todos (escopo) | — | `200` `{ data: customer }` (`archivedAt = now`) |
| `POST` | `/customers/:id/restore` | Todos (escopo) | — | `200` `{ data: customer }` (`archivedAt = null`; revalida unicidade de e-mail) |
| `POST` | `/customers/:id/transfer` | `ADMIN`, `MANAGER` | `{ newOwnerId, transferOpenDeals?: boolean, note? }` | `200` `{ data: customer }` (atômico: atualiza cliente + opcionalmente negócios abertos + grava histórico + audit) |
| `GET` | `/customers/:id/interactions` | Todos (escopo) | Query: `dealId?, type?, page?, pageSize?` | `200` lista cronológica decrescente com dados do autor |
| `POST` | `/customers/:id/interactions` | Todos (escopo) | `{ dealId?, type, content, occurredAt? }` | `201` `{ data: interaction }` |

#### 4.5 Funil e Etapas
| Método | Rota | Perfil | Entrada (Resumo) | Saída / Status |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/pipeline/stages` | Todos | — | `200` `{ data: stages[] }` ordenado por `position ASC` |
| `POST` | `/pipeline/stages` | `ADMIN` | `{ name, color, type, position? }` | `201` `{ data: stage }` |
| `PATCH` | `/pipeline/stages/:id` | `ADMIN` | `{ name?, color?, type? }` | `200` `{ data: stage }` (valida mínimo de 1 `OPEN`, 1 `WON`, 1 `LOST`) |
| `POST` | `/pipeline/stages/reorder` | `ADMIN` | `{ stageIds: string[] }` | `200` `{ data: stages[] }` (atômico; preserva todos os vínculos de negócios) |
| `DELETE` | `/pipeline/stages/:id` | `ADMIN` | Body opcional `{ transferToStageId?: string }` | `204` (`409` se houver negócios vinculados sem `transferToStageId`; valida mínimo de etapas por tipo) |

#### 4.6 Oportunidades e Kanban
| Método | Rota | Perfil | Entrada (Resumo) | Saída / Status |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/deals` | Todos (escopo) | Query: `stageId?, ownerId?, customerId?, priority?, search?, archived?, view?: "list" \| "kanban", page?, pageSize?` | `200` lista paginada ou colunas agrupadas com `count` e `totalAmountCents` |
| `POST` | `/deals` | Todos (escopo) | `{ customerId, stageId, ownerId?, title, amountCents, priority?, expectedCloseAt? }` | `201` `{ data: deal }` (grava `deal_history` `CREATED` + audit) |
| `GET` | `/deals/:id` | Todos (escopo) | — | `200` `{ data: { deal, customer, stage, owner, history, interactions, tasks } }` |
| `PATCH` | `/deals/:id` | Todos (escopo) | `{ title?, amountCents?, priority?, expectedCloseAt?, lossReason? }` | `200` `{ data: deal }` |
| `POST` | `/deals/:id/move` | Todos (escopo) | `{ toStageId, lossReason?, note? }` | `200` `{ data: deal }` (atômico: valida `lossReason` se `LOST`, atualiza `closedAt`, cria `deal_history` e `audit_log`) |
| `POST` | `/deals/:id/transfer` | `ADMIN`, `MANAGER` | `{ newOwnerId, note? }` | `200` `{ data: deal }` (atômico: preserva histórico com `OWNER_CHANGED`) |
| `POST` | `/deals/:id/archive` | Todos (escopo) | — | `200` `{ data: deal }` |
| `POST` | `/deals/:id/restore` | Todos (escopo) | — | `200` `{ data: deal }` |
| `GET` | `/deals/:id/history` | Todos (escopo) | — | `200` `{ data: history[] }` com nomes de ator, etapa origem/destino e responsável origem/destino |

#### 4.7 Tarefas / Agenda e Metas
| Método | Rota | Perfil | Entrada (Resumo) | Saída / Status |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/tasks` | Todos (escopo) | Query: `status?, priority?, type?, assigneeId?, customerId?, dealId?, overdueOnly?, from?, to?, page?, pageSize?` | `200` lista paginada + flag calculada `isOverdue` |
| `POST` | `/tasks` | Todos (escopo) | `{ title, description?, type, dueAt, priority, assigneeId?, customerId?, dealId? }` | `201` `{ data: task }` |
| `PATCH` | `/tasks/:id` | Todos (escopo) | `{ title?, description?, type?, dueAt?, priority?, status?, assigneeId? }` | `200` `{ data: task }` |
| `POST` | `/tasks/:id/complete` | Todos (escopo) | — | `200` `{ data: task }` (`status = COMPLETED`, `completedAt = now`) |
| `POST` | `/tasks/:id/reopen` | Todos (escopo) | — | `200` `{ data: task }` (`status = PENDING`, `completedAt = null`) |
| `GET` | `/goals` | Todos (escopo) | Query: `scope?, userId?, managerId?, periodStart?, periodEnd?` | `200` `{ data: goalsWithProgress[], ranking }` (realizado, %, saldo, projeção com `isEstimate: true`) |
| `POST` | `/goals` | `ADMIN`, `MANAGER` *(validar)* | `{ scope, userId?, managerId?, periodStart, periodEnd, targetCents }` | `201` `{ data: goal }` |
| `PATCH` | `/goals/:id` | `ADMIN`, `MANAGER` *(validar)* | `{ periodStart?, periodEnd?, targetCents? }` | `200` `{ data: goal }` |
| `POST` | `/goals/:id/archive` | `ADMIN`, `MANAGER` *(validar)* | — | `200` `{ data: goal }` |

#### 4.8 Dashboard, Relatórios e Auditoria
| Método | Rota | Perfil | Entrada (Resumo) | Saída / Status |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/dashboard` | Todos (escopo) | Query: `periodStart, periodEnd, ownerId?, managerId?` | `200` `{ data: { kpis, revenueSeries, funnelBreakdown, goalProgress, upcomingTasks } }` |
| `GET` | `/reports/sales` | Todos (escopo) | Query: `periodStart, periodEnd, ownerId?, managerId?, stageType?` | `200` `{ data: { summary, byConsultant, byPeriod, deals } }` (totais idênticos ao Dashboard) |
| `GET` | `/reports/sales/export` | Todos (escopo) | Mesmos filtros de `/reports/sales` | `200` `text/csv; charset=utf-8` com BOM UTF-8, colunas sanitizadas contra CSV Injection e registro em `audit_logs` |
| `GET` | `/audit-logs` | Todos (escopo) | Query: `entityType?, action?, actorId?, from?, to?, page?, pageSize?` | `200` lista paginada de eventos sanitizados |

### Exemplo de Contrato de Movimentação no Kanban (`POST /api/v1/deals/:id/move`)
**Requisição:**
```json
{
  "toStageId": "stg_lost_01",
  "lossReason": "Orçamento adiado para o próximo trimestre",
  "note": "Cliente pediu retorno em 90 dias"
}
```
**Resposta (`200 OK`):**
```json
{
  "data": {
    "id": "dl_01...",
    "title": "Implantação Plano Comercial",
    "amountCents": 120000,
    "stageId": "stg_lost_01",
    "stageType": "LOST",
    "closedAt": "2026-12-02T14:35:00.000Z",
    "lossReason": "Orçamento adiado para o próximo trimestre",
    "updatedAt": "2026-12-02T14:35:00.000Z"
  }
}
```
**Erro quando `toStageId` é `LOST` e `lossReason` não foi informado (`422 Unprocessable Entity`):**
```json
{
  "error": {
    "code": "LOSS_REASON_REQUIRED",
    "message": "Informe o motivo da perda ao mover uma oportunidade para etapa perdida.",
    "details": [{ "field": "lossReason", "message": "Motivo obrigatório (mínimo de 3 caracteres)." }],
    "requestId": "req-a91e4f02"
  }
}
```

---

## 5. Design System e Tokens de Interface

Os tokens serão definidos em CSS variables (`apps/web/src/styles/tokens.css`) consumidas pelo Tailwind CSS v4 e pelos componentes `shadcn/ui`:

| Token Semântico | Tema Escuro (Padrão) | Tema Claro | Uso |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#0B1120` | `#F8FAFC` | Fundo geral da aplicação |
| `--bg-surface` | `#111827` | `#FFFFFF` | Cards, painéis, modais, sidebar |
| `--bg-elevated` | `#1E293B` | `#F1F5F9` | Hover, colunas Kanban, inputs secundários |
| `--border-subtle` | `#1F2937` | `#E2E8F0` | Divisórias e bordas de cards |
| `--text-primary` | `#F8FAFC` | `#0F172A` | Títulos e valores principais |
| `--text-secondary` | `#94A3B8` | `#475569` | Rótulos, metadados e legendas |
| `--color-primary` | `#8B5CF6` | `#7C3AED` | Botões primários, foco, item ativo |
| `--color-secondary` | `#06B6D4` | `#0891B2` | Séries secundárias, badges de destaque |
| `--color-success` | `#22C55E` | `#16A34A` | Vendas ganhas, metas atingidas, toasts OK |
| `--color-warning` | `#F59E0B` | `#D97706` | Alertas, tarefas vencendo, projeções |
| `--color-danger` | `#EF4444` | `#DC2626` | Perdas, vencidos, erros e confirmações críticas |

- **Tipografia:** `Inter` (`@fontsource/inter`, pesos 400, 500, 600, 700), `font-variant-numeric: tabular-nums` para KPIs, tabelas monetárias e somatórios do Kanban.
- **Responsividade:** Breakpoints `sm` (640px), `md` (768px), `lg` (1024px), `xl` (1280px). No mobile, tabelas críticas viram cards legíveis e o Kanban permite alternar entre scroll horizontal suave e seletor por etapa com botão "Mover".

---

## 6. Segurança, Sanitização CSV e Gestão de Memória

### Controles Obrigatórios de Segurança
1. **Cabeçalhos HTTP:** `@fastify/helmet` com CSP adequada para SPA, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`.
2. **Prevenção de SQL Injection:** exclusivamente Prisma ORM parametrizado; zero SQL concatenado.
3. **Prevenção de Vazamento em Logs:** logger Pino da Fastify configurado com `redact: ['req.headers.cookie', 'req.headers.authorization', 'req.body.password', 'req.body.currentPassword', 'req.body.newPassword']`.
4. **Sanitização de Exportação CSV (`src/shared/csv.ts`):**
   - Toda célula textual que iniciar (mesmo após espaços/tabs) com `=`, `+`, `-`, `@`, `\t` ou `\r` recebe prefixo apóstrofo (`'`) antes do escape de aspas RFC-4180, prevenindo CSV Formula Injection em Excel/LibreOffice.
   - Prefixo UTF-8 BOM (`\uFEFF`) para acentuação correta em Excel no Windows PT-BR.
5. **Segredos e Ambiente:** `.env` listado no `.gitignore`; `.env.example` documentado apenas com placeholders (`CHANGE_ME_MIN_32_CHARS`). Validação estrita no boot da API com falha imediata se `JWT_ACCESS_SECRET` tiver menos de 32 caracteres ou usar valor padrão inseguro em produção.

### Otimizações para Baixo Consumo de RAM (Windows 10 / 4 GB)
1. **Sem containers nem brokers:** apenas 2 processos leves em dev (API Node/tsx + Vite dev server) ou 1 processo único em preview/produção (Fastify servindo build estático opcionalmente ou Vite preview).
2. **Limites de Heap:** scripts npm configurados com `NODE_OPTIONS=--max-old-space-size=512` (API/testes) e `768` (build Web) via `cross-env` para compatibilidade Windows/PowerShell.
3. **Execução controlada do Vitest:** `fileParallelism: false` para testes de integração SQLite (evita contenção `SQLITE_BUSY` e reduz pico de RAM em ~60%) e `maxWorkers: 2` para testes unitários.
4. **SQLite otimizado:** `PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`.

---

## 7. Riscos Técnicos Identificados e Mitigações

| Risco | Severidade | Probabilidade | Mitigação Planejada |
| :--- | :--- | :--- | :--- |
| **Ausência de VS Build Tools (`cl.exe`) no Windows** causar falha em pacotes nativos (`node-gyp`) | Alta | Alta | Fixar `prisma@6.19.3` (engine pré-compilada) e usar `@node-rs/argon2` (binário Win64 pré-compilado) com `bcryptjs` testado como fallback. |
| **Instalação acidental de versões RC/incompatíveis** (`prisma@8-rc`, `typescript@7`) | Alta | Média | Fixar faixas explícitas no `package.json` desde a Fase 01 e validar `npm ls` + `typecheck` + `lint`. |
| **Pressão de memória RAM** (~667 MB livres observados na máquina) | Alta | Alta | Limitar heap V8, desativar paralelismo excessivo no Vitest, evitar source maps pesados em produção e rodar dev servers sob demanda. |
| **Contenção de escrita SQLite (`SQLITE_BUSY`)** em testes paralelos ou operações concorrentes | Média | Média | Habilitar `WAL` + `busy_timeout = 5000` e rodar suíte de integração SQLite em modo sequencial por arquivo com banco de teste isolado. |
| **Divergência de totais entre Dashboard, Metas e Relatórios** | Média | Média | Centralizar todas as fórmulas em `apps/api/src/modules/reports/metrics.service.ts` e cobrir com testes de equivalência entre endpoints. |
| **Fuga de dados entre organizações ou consultores (IDOR)** | Crítica | Baixa (com mitigação) | Chaves estrangeiras compostas `(organization_id, id)` no SQLite + `ActorContext` obrigatório + suíte dedicada de testes de isolamento em todos os módulos. |
| **Persistência em hospedagem gratuita futura (R$ 0)** | Média | Alta (pós-MVP) | PaaS gratuitos (Render/Koyeb) possuem disco efêmero (apagam arquivo `.db` no restart). No MVP a demonstração é local; na evolução gratuita, migrar SQLite local para **Turso (libSQL free tier)** ou **Neon/Supabase (PostgreSQL free tier)** mantendo o mesmo schema Prisma. |
