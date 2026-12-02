# Nexus CRM

Sistema SaaS de gestão comercial desenvolvido em português do Brasil (`pt-BR`) para pequenas empresas e equipes de vendas, com arquitetura modular por domínio, isolamento multi-tenant no banco e na API, controle de acesso por perfil (RBAC), histórico imutável de negociações e dados exclusivamente fictícios.

**Demonstração online (Vercel + Supabase PostgreSQL):** https://nexus-crm-umber-two.vercel.app  
*(Contas de teste fictícias na seção [Contas Fictícias de Demonstração](#contas-fictícias-de-demonstração) — senha `NexusDemo2026!`)*

![Dashboard do Nexus CRM em tema escuro](./docs/assets/dashboard-dark.png)

---

## Visão do Problema e Solução

Pequenas empresas frequentemente controlam leads, propostas e metas em planilhas desconectadas — o que gera perda de histórico quando um vendedor sai, divergência entre indicadores do funil e relatórios, e ausência de controle sobre quem pode visualizar ou transferir carteiras.

O **Nexus CRM** centraliza o ciclo comercial completo em uma aplicação web responsiva (desktop e mobile) rodando localmente sem custos de infraestrutura (`R$ 0`, sem Docker, Redis ou serviços pagos), mantendo rigor técnico de produção em segurança, integridade relacional e testabilidade.

---

## Funcionalidades Implementadas

| Código | Módulo | Principais Recursos |
| :--- | :--- | :--- |
| **RF-01** | **Autenticação e Sessões** | Login por e-mail/senha com hash Argon2id, cookies `HttpOnly`, rotação de refresh token com detecção de reuso, revogação imediata no logout e na troca de senha, proteção CSRF e rate limiting. |
| **RF-02** | **Dashboard Executivo** | KPIs calculados em tempo real sobre dados persistidos (Vendas ganhas, Conversão, Pipeline aberto, Clientes ativos e Meta), projeção linear sinalizada como `Estimativa`, filtros de período/escopo sincronizados na URL e gráficos interativos (Recharts). |
| **RF-03** | **Clientes** | Cadastro completo, busca com debounce, filtros por classificação/responsável/arquivamento, prevenção de duplicidade de e-mail ativo (`409`), arquivamento lógico, restauração, transferência de carteira preservando histórico e ficha completa. |
| **RF-04 / RF-05** | **Oportunidades e Kanban** | Visão Kanban (`dnd-kit`) e visão Lista, somatório monetário por etapa, movimentação atômica com gravação de `deal_history`, **seletor acessível de etapa por teclado/mobile em cada card**, motivo obrigatório de perda (`LOST`) e reabertura preservando 100% do histórico. |
| **RF-06** | **Interações Comerciais** | Timeline cronológica unificada na ficha do cliente e no detalhe da oportunidade, com autor, tipo de contato, vínculo opcional com negócio e fuso da organização (`America/Recife`). |
| **RF-07** | **Equipes e Usuários** | Gestão de Administradores, Gerentes e Consultores, vínculo gerente–consultor na mesma organização, desativação com revogação imediata de sessões e redistribuição atômica de carteira preservando autoria e histórico. |
| **RF-08** | **Metas e Ranking** | Metas em três escopos (`Organização`, `Equipe` e `Individual`), cálculo de realizado, percentual, saldo restante, projeção linear marcada como `Estimativa` e ranking comercial com desempate determinístico. |
| **RF-09** | **Agenda e Tarefas** | Criação e edição de tarefas/follow-ups vinculados a clientes ou negócios, destaque dinâmico de tarefas vencidas, conclusão e reabertura mantendo histórico, visão Lista e Calendário mensal navegável. |
| **RF-10** | **Relatórios e CSV** | Relatório comercial conciliado com o Dashboard (mesma fonte única de cálculo), desempenho por consultor e exportação CSV autenticada com BOM UTF-8 e sanitização anti-CSV Injection. |
| **RF-11** | **Configurações** | Perfil e troca de senha, alternância persistida entre temas escuro e claro, dados da organização e gestão completa de etapas do funil (criar, editar, reordenar e excluir com transferência obrigatória de negócios). |
| **RF-12** | **Auditoria** | Log append-only de eventos críticos (autenticação, cadastros, movimentações, transferências, alterações administrativas e exportações) filtrado por escopo e sanitizado contra vazamento de segredos. |
| **Onboarding** | **Tutorial Interativo** | Tour guiado passo a passo ativado automaticamente no primeiro acesso de cada novo usuário, adaptado por perfil (Administrador, Gerente e Consultor), com navegação real entre telas, barra de progresso e reabertura a qualquer momento pelo topo ou Configurações. |
| **Apresentação** | **Welcome, Planos e Marca** | Página pública de recepção (`/welcome` e `/` para visitantes) com logo SVG autoral animada, benefícios do produto, planos do CRM (Essencial, Profissional e Enterprise com alternância Mensal/Anual `-20%`) e acesso rápido por perfil na tela de Login. |

---

## Capturas Reais do Sistema

Todas as imagens abaixo foram capturadas diretamente da aplicação em execução com dados fictícios da organização de demonstração **Horizonte Soluções Comerciais Ltda**.

### Dashboard — Tema Claro e Tema Escuro
| Tema Escuro (Padrão) | Tema Claro |
| :---: | :---: |
| ![Dashboard Dark](./docs/assets/dashboard-dark.png) | ![Dashboard Light](./docs/assets/dashboard-light.png) |

### CRM / Kanban e Gestão de Clientes
| Funil Kanban (`dnd-kit` + Seletor Acessível) | Gestão de Clientes |
| :---: | :---: |
| ![CRM Kanban](./docs/assets/kanban-dark.png) | ![Clientes](./docs/assets/customers-dark.png) |

### Metas, Agenda e Relatórios
| Metas e Ranking Comercial | Agenda (Calendário Mensal) |
| :---: | :---: |
| ![Metas](./docs/assets/goals-dark.png) | ![Agenda](./docs/assets/agenda-dark.png) |

| Relatórios Comerciais e Exportação CSV | Tela de Login com Logo Animada |
| :---: | :---: |
| ![Relatórios](./docs/assets/reports-dark.png) | ![Login](./docs/assets/login-dark.png) |

### Página Welcome (Recepção, Benefícios e Planos)
![Página Welcome do Nexus CRM](./docs/assets/welcome-hero-dark.png)

### Tutorial Interativo Passo a Passo (Novos Usuários)
| Boas-vindas no Primeiro Acesso | Tour Flutuante Navegando pelo Kanban |
| :---: | :---: |
| ![Boas-vindas Tutorial](./docs/assets/onboarding-welcome-dark.png) | ![Tour Guiado no Kanban](./docs/assets/onboarding-tour-dark.png) |

### Experiência Mobile (`375×812`)
| Dashboard Mobile | CRM / Kanban Mobile |
| :---: | :---: |
| ![Dashboard Mobile](./docs/assets/mobile-dashboard-dark.png) | ![Kanban Mobile](./docs/assets/mobile-kanban-dark.png) |

---

## Arquitetura e Stack Tecnológica

O projeto utiliza um monorepo **npm workspaces** com separação por domínio:

```text
nexus-crm/
├── apps/
│   ├── api/            # Fastify 5, Prisma 6.19, SQLite (WAL + FKs compostas), Argon2id, Zod
│   └── web/            # React 19, Vite 8, Tailwind CSS v4, Recharts, dnd-kit, TanStack Query
├── packages/
│   └── shared/         # Enums de domínio, schemas Zod, helpers monetários (centavos/BRL) e RBAC
└── docs/               # Escopo, Arquitetura, Modelo de Dados, Roadmap, Roteiro e Deploy
```

### Principais Decisões Técnicas e de Segurança
- **Isolamento multi-tenant em profundidade:** além da filtragem obrigatória por `organizationId` e escopo RBAC (`ADMIN`, `MANAGER`, `CONSULTANT`) em todas as consultas da API, o schema SQLite impõe chaves estrangeiras compostas (`organization_id`, `id`) e triggers que impedem vínculos entre registros de organizações distintas.
- **Autorização antes da validação de payload (`preValidation`):** todas as rotas protegidas validam sessão JWT, CSRF (`Origin` + double-submit `nexus_csrf` / `X-CSRF-Token`) e perfil RBAC antes da validação de schema Zod, garantindo retorno `401`/`403` sem vazar regras internas.
- **Valores financeiros em centavos inteiros:** todo montante monetário é armazenado como inteiro (`amount_cents`, `target_cents`), evitando erros de ponto flutuante e formatado com `tabular-nums` em BRL.
- **Datas padronizadas:** armazenamento em UTC no banco e cálculo/exibição no fuso horário da organização (`America/Recife` por padrão), garantindo consistência de fechamento mensal entre Dashboard, Metas e Relatórios.
- **Otimizado para máquinas modestas:** compatível com Windows 10 com 4 GB de RAM, sem Docker ou serviços externos obrigatórios, com code-splitting por rota no frontend e limites de memória configurados nos scripts npm.

---

## Pré-requisitos

- **Node.js** `>= 22.12` (validado em `v24.13.0` no Windows 10)
- **npm** `>= 10` (validado em `11.6.2`)
- **Git**

---

## Instalação e Execução Local

### 1. Clonar e instalar dependências
```bash
git clone https://github.com/ErysonMendonca/nexus-crm.git
cd nexus-crm
npm install
```

### 2. Configurar variáveis de ambiente
Copie o arquivo `.env.example` para `.env` na raiz e para `apps/api/.env`:

**PowerShell (Windows):**
```powershell
Copy-Item .env.example .env
Copy-Item .env.example apps/api/.env
```

**Bash (Linux/macOS):**
```bash
cp .env.example .env
cp .env.example apps/api/.env
```

Abra `.env` e `apps/api/.env` e defina um valor aleatório de pelo menos 32 caracteres em `JWT_ACCESS_SECRET` (exemplo em PowerShell):
```powershell
$b = New-Object byte[] 48
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
($b | ForEach-Object { $_.ToString('x2') }) -join ''
```

### 3. Criar o banco SQLite, aplicar migrations e popular o seed fictício
```bash
npm run db:migrate
npm run db:seed
```

### 4. Compilar o pacote compartilhado e iniciar API + Web
Em um primeiro terminal (API na porta `3333`):
```bash
npm run build -w @nexus/shared
npm run dev:api
```

Em um segundo terminal (Web na porta `5173` com proxy automático `/api`):
```bash
npm run dev:web
```

Acesse:
- **Aplicação Web:** `http://localhost:5173`
- **Healthcheck da API:** `http://127.0.0.1:3333/api/v1/health`

---

## Contas Fictícias de Demonstração

O seed (`npm run db:seed`) é idempotente e cria duas organizações fictícias independentes para validação de perfis e isolamento multi-tenant.

**Senha padrão de ambiente local:** `NexusDemo2026!`

| Organização | Perfil | E-mail | Finalidade na Demonstração |
| :--- | :--- | :--- | :--- |
| Horizonte Soluções Comerciais Ltda | Administrador | `admin@horizonte.demo` | Acesso total à organização, equipes, etapas e auditoria |
| Horizonte Soluções Comerciais Ltda | Gerente (Equipe Norte) | `gerente.norte@horizonte.demo` | Visão da própria carteira e dos consultores da Equipe Norte |
| Horizonte Soluções Comerciais Ltda | Gerente (Equipe Sul) | `gerente.sul@horizonte.demo` | Visão da própria carteira e dos consultores da Equipe Sul |
| Horizonte Soluções Comerciais Ltda | Consultor (Equipe Norte) | `camila.silva@horizonte.demo` | Visão restrita aos próprios clientes, negócios e metas |
| Horizonte Soluções Comerciais Ltda | Consultor (Inativo) | `inativo@horizonte.demo` | Teste de bloqueio de acesso para usuário desativado |
| Vértice Serviços Digitais Ltda | Administrador (Org 2) | `admin@vertice.demo` | Teste de isolamento total entre organizações |

---

## Qualidade, Testes e Build

Execute os comandos abaixo a partir da raiz do monorepo:

```bash
npm run lint          # ESLint 9 em todo o monorepo
npm run typecheck     # Verificação TypeScript estrita (shared, api e web)
npm test              # Suíte completa: 54 testes em 19 arquivos (unitários, integração e segurança)
npm run build         # Build de produção completo (shared, api e web)
```

A suíte automatizada inclui testes dedicados de:
- Integridade relacional e isolamento multi-tenant no SQLite (`database-integrity.spec.ts`);
- Autenticação, rotação de refresh token, revogação, CSRF e rate limiting (`auth.spec.ts`);
- Matriz transversal de segurança, bloqueio cross-org, cross-consultor e escalação de privilégio (`test/security/isolation.spec.ts`);
- Conciliação entre Dashboard, Metas e Relatórios + sanitização anti-CSV Injection (`dashboard.spec.ts`, `phase5-productivity.spec.ts`);
- Componentes críticos do frontend (`LoginPage`, `DashboardPage`, `CustomersPage`, `CRM Kanban`, `GoalsPage`, `AgendaPage`).

---

## Limitações Conhecidas do MVP

Conforme escopo definido para a v1.0, os itens abaixo ficam intencionalmente fora do MVP atual e preparados para evolução futura:
- Integrações externas de WhatsApp, e-mail transacional/SMTP, telefonia e faturamento/cobrança;
- Envio automático de convites por e-mail (usuários são criados e ativados diretamente pelo Administrador);
- Rate limiting distribuído via Redis (no MVP utiliza armazenamento em memória adequado a instância única);
- Persistência em disco compartilhado para deploys em nuvem efêmera (consulte a análise em [Deploy Gratuito e Publicação](./docs/DEPLOYMENT_AND_PUBLICATION.md)).

---

## Documentação Completa

- [Escopo, Requisitos e Matriz de Permissões](./docs/PROJECT_SCOPE.md)
- [Arquitetura, Segurança e Contratos da API](./docs/ARCHITECTURE.md)
- [Modelo de Dados e Integridade Relacional](./docs/DATABASE.md)
- [Roadmap, Critérios de Aceite e Rastreabilidade](./docs/ROADMAP.md)
- [Roteiro de Demonstração (Vídeo e Apresentação)](./docs/DEMO_SCRIPT.md)
- [Viabilidade de Deploy Gratuito (R$ 0) e Checklist de Publicação](./docs/DEPLOYMENT_AND_PUBLICATION.md)

---

## Aviso de Dados Fictícios e Licença

Este é um projeto autoral desenvolvido integralmente com código próprio para fins de demonstração técnica e portfólio profissional. Todos os nomes de empresas, pessoas, e-mails, telefones, valores comerciais e históricos presentes no seed e nas capturas de tela são **exclusivamente fictícios**.

Distribuído sob a licença [MIT](./LICENSE).
