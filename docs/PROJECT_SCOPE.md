# Nexus CRM — Escopo do Produto, Requisitos e Permissões

- **Versão do documento:** 1.0 (Planejamento Inicial)
- **Data:** 02/12/2026
- **Base de referência:** `PROJECT NEXUS CRM | MASTER SPECIFICATION v1.0`
- **Estado:** Aprovado com recomendações padrão (D1–D6) em 02/12/2026 — Fase 01 em andamento

---

## 1. Visão Geral e Objetivos

O **Nexus CRM** é uma aplicação web SaaS de gestão comercial voltada a pequenas empresas e equipes de vendas, construída em português do Brasil (`pt-BR`), com código próprio, dados exclusivamente fictícios e investimento inicial **R$ 0**.

### Objetivos do MVP
1. **Portfólio profissional demonstrável:** aplicação funcional de ponta a ponta para exibição em GitHub, LinkedIn, Workana e 99Freelas, sem funcionalidades fictícias nem botões sem comportamento real.
2. **Base modular pronta para evolução comercial:** arquitetura multi-tenant por organização, separada por domínio, permitindo evolução futura para SaaS por assinatura ou implantação dedicada.
3. **Execução local leve:** compatível com ambiente Windows 10 com restrição de memória (meta de referência 4 GB de RAM), sem Docker, Redis, microsserviços ou serviços pagos obrigatórios.

### Demonstração Principal (Fluxo Ponta a Ponta)
> Cadastrar um cliente fictício → criar uma oportunidade de **R$ 1.200,00** → movimentá-la para a etapa **Proposta** (via drag-and-drop ou ação acessível) → registrar uma interação de contato → fechar a oportunidade como **Ganho** → recarregar a página e comprovar que histórico, auditoria, pipeline, metas, relatório e indicadores do dashboard refletem integralmente a operação persistida no banco.

---

## 2. Limites de Escopo

### Dentro do MVP
- Autenticação, sessões protegidas com revogação, alteração de senha e controle de acesso por perfil (`ADMIN`, `MANAGER`, `CONSULTANT`) com isolamento rigoroso por organização.
- Dashboard executivo e operacional com filtros de período e escopo e indicadores calculados a partir de dados persistidos.
- Gestão de Clientes (CRUD, busca, filtros, classificação, arquivamento lógico, transferência de responsável, notas, interações e oportunidades associadas).
- Gestão de Oportunidades e Funil Kanban (arrastar/soltar com `dnd-kit` + alternativa acessível sem arrastar, totais por etapa, histórico cronológico de movimentações e transferências, reabertura preservando histórico).
- Interações comerciais (contato, reunião, e-mail, mensagem registrada manualmente, nota) vinculadas ao cliente e opcionalmente à oportunidade.
- Gestão de Equipes e Usuários (cadastro, ativação/desativação, vínculo consultor–gerente, redistribuição de carteira preservando histórico, indicadores individuais).
- Metas comerciais (individuais, de equipe e da organização por período) com realizado, percentual, saldo, ranking e projeção simples sinalizada como estimativa.
- Agenda e Tarefas (tarefas, follow-ups, reuniões e lembretes internos com prazo, prioridade, status, listagem de pendências/vencidos, conclusão com histórico e visualização em calendário).
- Relatórios comerciais (vendas por período e consultor, conversão e desempenho) com exportação CSV protegida por permissão e sanitização anti-CSV Injection, com totais idênticos ao Dashboard.
- Configurações (dados da organização, perfil, preferência de tema claro/escuro e personalização/reordenação de etapas do funil).
- Auditoria de ações relevantes, sem exposição de senhas, hashes ou tokens.
- Testes automatizados (foco em auth, isolamento multi-tenant, RBAC, cálculos e fluxos críticos), seed fictício realista e documentação completa.

### Fora do MVP (Não Implementar)
- Integração real com API oficial/não oficial do WhatsApp ou mensageiros externos.
- Cobrança recorrente, gateways de pagamento, emissão fiscal e gestão de assinaturas.
- Inteligência artificial embarcada, automações externas (webhooks/n8n/Zapier) e marketplaces.
- Aplicativos móveis nativos (Android/iOS).
- Comissionamento avançado por faixas/regras complexas.
- Infraestrutura distribuída, containers Docker, Redis ou microsserviços.

---

## 3. Requisitos Funcionais (RF-01 a RF-12)

| ID | Módulo | Escopo Funcional | Critérios de Aceite Principais |
| :--- | :--- | :--- | :--- |
| **RF-01** | Autenticação | Login por e-mail e senha, logout, renovação de sessão, proteção de rotas, bloqueio de usuário inativo e alteração de senha. | Credenciais inválidas retornam erro genérico sem revelar existência do e-mail; rotas protegidas retornam `401` sem sessão válida; logout e desativação invalidam acesso imediatamente; alteração de senha exige senha atual e revoga demais sessões. |
| **RF-02** | Dashboard | Indicadores de vendas ganhas, conversão, clientes ativos, pipeline aberto, meta atingida e gráficos de evolução temporal e funil. | Todos os valores vêm do banco via agregação real; filtros de período e escopo alteram cards e gráficos coerentemente; zero números fixos/mockados. |
| **RF-03** | Clientes | Criar, listar, pesquisar, filtrar, editar, arquivar/restaurar e transferir responsável; detalhar contatos, classificação, notas, histórico e oportunidades. | Campos obrigatórios validados (Zod); duplicidade de e-mail bloqueada entre clientes ativos da mesma organização; arquivamento preserva histórico e oportunidades; transferência registra evento auditável. |
| **RF-04** | Oportunidades | Criar negócio ligado a cliente, etapa, responsável, valor em centavos, prioridade e previsão de fechamento; editar, transferir e arquivar/restaurar. | Valor negativo rejeitado; vínculos (cliente, etapa, responsável) validados na mesma organização e escopo; fechamento como ganho/perdido grava `closed_at`; perda exige `loss_reason`. |
| **RF-05** | Kanban | Exibir negócios agrupados por etapa do funil, movimentar por drag-and-drop ou botão/menu acessível, atualizar contagem e soma por coluna e persistir mudança. | Movimentação executada de forma atômica (atualiza negócio + cria `deal_history` + cria `audit_log`); totalizadores e etapa permanecem consistentes após reload; alternativa sem mouse totalmente funcional por teclado. |
| **RF-06** | Interações | Registrar ligação, e-mail, reunião, registro de contato ou nota vinculada ao cliente e opcionalmente à oportunidade. | Histórico exibido em ordem cronológica com autor, tipo, conteúdo e data/hora no fuso da organização; registros existentes nunca são sobrescritos silenciosamente. |
| **RF-07** | Equipes | Cadastrar usuários, ativar/desativar contas, associar consultores a gerentes, redistribuir carteira e acompanhar desempenho individual. | Associação gerente–consultor validada na mesma organização; conta desativada perde acesso imediatamente; redistribuição de clientes/negócios preserva histórico de interações e movimentações. |
| **RF-08** | Metas | Cadastrar metas individuais, de equipe e organizacionais por período; calcular realizado, percentual, saldo, ranking e projeção simples. | Validação de `period_start <= period_end`, escopo coerente e `target_cents > 0`; sem divisão por zero quando meta inexistente/zero; projeção claramente sinalizada como estimativa. |
| **RF-09** | Agenda e Tarefas | Criar tarefas, follow-ups, reuniões e lembretes internos com prazo, prioridade, responsável, vínculo opcional (cliente/negócio) e status; listar pendentes/vencidos e visualizar em calendário mensal/semanal. | Vencimento calculado dinamicamente em relação ao instante atual; conclusão registra `completed_at` e mantém histórico; filtros por responsável, status, prioridade e período funcionam de forma consistente. |
| **RF-10** | Relatórios | Relatório de vendas por período e consultor, taxa de conversão, funil e desempenho comercial, com exportação CSV. | Totais coincidem exatamente com o Dashboard para o mesmo período e escopo; CSV respeita permissões, aplica filtros ativos e neutraliza fórmulas maliciosas (`=`, `+`, `-`, `@`). |
| **RF-11** | Configurações | Editar dados da organização (nome, fuso horário), perfil pessoal, preferência de tema (claro/escuro) e gerenciar etapas do funil (criar, renomear, cor, tipo, reordenar, remover). | Reordenação não perde nem desconecta negócios; exclusão de etapa com negócios vinculados é bloqueada até transferência explícita para outra etapa; organização mantém ao menos 1 etapa `OPEN`, 1 `WON` e 1 `LOST`. |
| **RF-12** | Auditoria | Registrar e consultar ações críticas (auth, criação/edição/arquivamento, movimentação de etapa, troca de responsável, alteração de configuração e exportação de relatório). | Logs são somente-acréscimo (append-only), filtráveis por entidade/ação/período dentro do escopo autorizado e jamais armazenam senhas, hashes ou tokens. |

---

## 4. Regras de Negócio e Fórmulas de Indicadores

### Regras de Negócio (RN-01 a RN-07)

| Regra | Definição Verificável |
| :--- | :--- |
| **RN-01 Isolamento** | Toda leitura e escrita é obrigatoriamente filtrada pelo `organization_id` e pelo conjunto de usuários visíveis derivados da sessão autenticada no backend. Identificadores de organização ou perfil enviados no payload do cliente são ignorados ou rejeitados. |
| **RN-02 Valores Monetários** | Todos os valores monetários (BRL) são armazenados como inteiros em centavos (`amount_cents`, `target_cents`). Valores negativos são rejeitados em oportunidades (`amount_cents >= 0`) e metas (`target_cents > 0`). Formatação `R$ 1.200,00` ocorre somente na apresentação/exportação. |
| **RN-03 Datas e Fuso Horário** | Todos os instantes são persistidos em UTC (ISO-8601). A conversão para exibição e o cálculo de limites de dia/mês nos filtros respeitam o fuso configurado na organização (padrão inicial: `America/Recife`). |
| **RN-04 Preservação de Histórico e Atomicidade** | Movimentações de etapa, reaberturas e transferências de responsável nunca apagam interações ou históricos anteriores. Operações críticas (mover negócio, transferir carteira, excluir etapa com transferência, alterar senha) executam em transação atômica (`$transaction`). |
| **RN-05 Arquivamento Lógico** | Clientes e oportunidades utilizam arquivamento lógico (`archived_at`) e nunca exclusão irreversível. Usuários utilizam desativação (`active = false`). Registros arquivados permanecem auditáveis e não somem do histórico passado. |
| **RN-06 Integridade de Etapas** | Toda etapa pertence a uma única organização e possui classificação explícita (`OPEN`, `WON`, `LOST`). Transições para `WON` gravam `closed_at`; transições para `LOST` gravam `closed_at` e exigem `loss_reason`; reabertura (`WON`/`LOST` → `OPEN`) limpa `closed_at` e `loss_reason`, registrando o evento em `deal_history` e `audit_logs`. |
| **RN-07 Responsabilidade** | Clientes, oportunidades e tarefas só podem ser atribuídos a um usuário **ativo** (`active = true`), pertencente à **mesma organização** e dentro do escopo que o ator tem permissão para gerenciar. |

### Fórmulas Oficiais de Indicadores (Fonte Única de Verdade)

Para garantir coerência absoluta entre **Dashboard**, **Metas** e **Relatórios**, os cálculos compartilham um único módulo de serviço no backend (`reports/metrics.service.ts`):

| Indicador | Fórmula Oficial | Observações / Casos de Borda |
| :--- | :--- | :--- |
| **Vendas ganhas (faturamento)** | `SUM(deals.amount_cents)` onde `stage.type = 'WON'`, `archived_at IS NULL`, `closed_at` dentro do intervalo `[start, end]` | Representa vendas fechadas no período, **não** fluxo de caixa recebido. Negócios reabertos têm `closed_at = null` e deixam de compor este total até novo fechamento. |
| **Taxa de conversão (%)** | `wonCount / (wonCount + lostCount) * 100`, considerando negócios não arquivados com `closed_at` no período e etapa `WON` ou `LOST` | Retorna `0` (nunca `NaN`) quando `wonCount + lostCount = 0`. Arredondado a 1 casa decimal na exibição. |
| **Pipeline aberto** | `SUM(deals.amount_cents)` e `COUNT(*)` de negócios onde `stage.type = 'OPEN'` e `archived_at IS NULL` | Reflete o estado atual do funil no escopo filtrado (independente da data de fechamento). |
| **Meta atingida (%)** | `(vendasGanhasNoPeriodoCents / targetCents) * 100` | Retorna `null` (exibido como `"Sem meta definida"` / `"—"`) quando não há meta cadastrada para o período/escopo ou quando `targetCents <= 0`. |
| **Saldo da meta** | `MAX(targetCents - vendasGanhasNoPeriodoCents, 0)` (e excedente quando realizado > meta) | Exibido com indicação clara de valor restante ou superávit. |
| **Clientes ativos** | `COUNT(customers)` onde `archived_at IS NULL` no escopo autorizado | Critério padrão proposto na Seção 06; aberto à confirmação na validação de planejamento. |
| **Projeção simples** | `ROUND((realizadoCents / diasDecorridos) * totalDiasDoPeriodo)` | Aplicável apenas quando o período está em andamento (`1 <= diasDecorridos < totalDiasDoPeriodo`). Se período futuro → `null`; se período encerrado → igual ao realizado. Sempre sinalizado na UI com selo **"Estimativa"**. |
| **Ranking de consultores** | Ordenação decrescente por: (1) `vendasGanhasCents`, (2) `taxaConversao`, (3) `quantidadeGanhos`, (4) `nome` A–Z | Considera usuários dentro do escopo visível do solicitante (Organização para Admin; Equipe para Gerente; próprio usuário para Consultor). |

---

## 5. Matriz de Permissões por Perfil e Escopo de Dados

### Definição dos Escopos
- **Administrador (`ADMIN`):** acesso total aos dados da sua própria organização (`organization_id = actor.organizationId`).
- **Gerente (`MANAGER`):** acesso aos registros da sua equipe — definida como `{ actor.id } ∪ { u.id | u.managerId = actor.id AND u.organizationId = actor.organizationId }` — e leitura das configurações gerais/etapas da organização.
- **Consultor (`CONSULTANT`):** acesso restrito aos seus próprios registros atribuídos (`owner_id = actor.id` / `assignee_id = actor.id`) e leitura das etapas do funil e do próprio perfil.

> **Regra de ouro de autorização:** toda verificação ocorre no backend antes da consulta ou mutação. Tentativa de acesso a recurso de **outra organização** ou **fora do escopo visível** retorna `404 Not Found` (evitando enumeração de IDs). Ação proibida para o papel do usuário (ex.: Consultor tentando criar usuário ou editar etapas) retorna `403 Forbidden`.

### Matriz Detalhada (Recurso × Ação × Perfil)

| Recurso / Ação | Administrador (`ADMIN`) | Gerente (`MANAGER`) | Consultor (`CONSULTANT`) |
| :--- | :--- | :--- | :--- |
| **Organização — Visualizar** | Sim (própria org) | Sim (leitura) | Sim (nome/fuso/tema básicos) |
| **Organização — Editar nome/fuso** | Sim | Não (`403`) | Não (`403`) |
| **Perfil próprio e tema — Editar** | Sim | Sim | Sim |
| **Usuários — Listar / Consultar** | Todos da org | Próprio + consultores da equipe | Apenas próprio perfil (`/auth/me`) |
| **Usuários — Criar / Editar papel / Ativar-Desativar / Vincular gerente** | Sim (mesma org) | Não (`403`) | Não (`403`) |
| **Equipes — Visualizar visão gerencial** | Todas as equipes da org | Apenas sua equipe | Não (`403`) |
| **Clientes — Listar / Detalhar** | Todos da org | Equipe (próprio + liderados) | Apenas atribuídos (`owner_id = self`) |
| **Clientes — Criar / Editar / Arquivar** | Sim (atribui a qualquer ativo da org) | Sim (atribui a si ou liderado ativo) | Sim (atribui apenas a si mesmo) |
| **Clientes — Transferir responsável** | Sim (qualquer ativo da org) | Sim (entre membros ativos da equipe) | Não (`403`) |
| **Oportunidades — Listar / Detalhar / Criar / Editar / Mover / Arquivar** | Todos da org | Equipe (próprio + liderados) | Apenas atribuídas (`owner_id = self`) |
| **Oportunidades — Transferir responsável** | Sim (qualquer ativo da org) | Sim (entre membros ativos da equipe) | Não (`403`) |
| **Funil / Etapas — Visualizar** | Sim | Sim | Sim |
| **Funil / Etapas — Criar / Editar / Reordenar / Excluir** | Sim | Não (`403`) | Não (`403`) |
| **Interações — Listar / Registrar** | Qualquer cliente/negócio da org | Clientes/negócios da equipe | Clientes/negócios atribuídos a si |
| **Tarefas / Agenda — Listar / Criar / Editar / Concluir** | Todas da org (atribui a qualquer ativo) | Da equipe (atribui a si ou liderado ativo) | Próprias/atribuídas (atribui apenas a si) |
| **Metas — Visualizar** | Organização, equipes e individuais | Sua equipe, seus liderados e meta coletiva da equipe | Própria meta individual (e resumo coletivo se habilitado) |
| **Metas — Criar / Editar / Arquivar** | Org, qualquer equipe ou usuário | Sua equipe e seus liderados *(validar)* | Não (`403`) |
| **Dashboard e Relatórios — Consultar** | Escopo org (pode filtrar por equipe/consultor) | Escopo equipe (pode filtrar por liderado) | Escopo individual (apenas próprios dados) |
| **Relatórios — Exportar CSV** | Sim (escopo org + filtros) | Sim (escopo equipe + filtros) | Sim (escopo próprio + filtros) |
| **Auditoria — Consultar logs** | Todos os eventos da org | Eventos gerados por ou sobre entidades da equipe | Eventos gerados por si ou sobre seus registros |

---

## 6. Experiência de Uso e Diretrizes Visuais

- **Tipografia:** `Inter` (carregada localmente via `@fontsource/inter` ou fonte system fallback segura para não depender de CDN externa instável).
- **Temas:** Escuro (padrão inicial alinhado à identidade Nexus) e Claro, com alternância persistida na preferência do usuário e suporte a contraste WCAG AA.
- **Paleta de Referência (Tema Escuro — Seção 02):**
  - Fundo principal: `#0B1120`
  - Superfície / Cards: `#111827`
  - Primária (ação principal / destaque): `#8B5CF6`
  - Secundária (acento / dados): `#06B6D4`
  - Sucesso: `#22C55E`
  - Alerta: `#F59E0B`
  - Erro / Perigo: `#EF4444`
- **Navegação:** Barra lateral fixa recolhível no desktop + drawer/menu responsivo em mobile (`Login → Dashboard → CRM (Kanban/Oportunidades) → Clientes → Equipes → Metas → Agenda → Relatórios → Auditoria → Configurações`).
- **Padrões Transversais Obrigatórios:**
  - Busca, filtros persistíveis via URL/query string e paginação nas listagens.
  - Estados de carregamento (skeletons), estados vazios orientados à ação e tratamento de erros amigáveis.
  - Confirmação explícita antes de ações destrutivas ou arquivamentos/transferências em lote.
  - Acessibilidade: foco visível (`focus-visible`), rótulos semânticos (`label`/`aria-label`), navegação por teclado e movimentação no Kanban sem arrastar (menu/botão "Mover para etapa...").

---

## 7. Decisões Validadas Antes da Implementação (Aprovadas em 02/12/2026)

| # | Tópico | Decisão Aprovada (Padrão) | Alternativa Descartada |
| :--- | :--- | :--- | :--- |
| **D1** | Unicidade de e-mail de usuário (`users.email`) | **Único globalmente**, permitindo login direto apenas com e-mail + senha. | Único por organização (exigiria campo extra de empresa/slug na tela de login). |
| **D2** | Regra de duplicidade em Clientes (`RF-03`) | Bloquear **e-mail duplicado** entre clientes ativos (`archived_at IS NULL`) da mesma organização (case-insensitive); telefone duplicado gera apenas aviso não bloqueante. | Bloquear também telefone normalizado duplicado. |
| **D3** | Gestão de metas por Gerente (`RF-08`) | Permitir que `MANAGER` crie/edite metas da própria equipe e de seus consultores; `ADMIN` gerencia todos os escopos. | Restringir criação/edição de metas exclusivamente ao `ADMIN`. |
| **D4** | Escopo próprio do Gerente (`Seção 03`) | Gerente vê e opera tanto os registros dos seus consultores quanto os atribuídos a ele próprio (`owner_id = manager.id`). | Gerente apenas supervisiona e não possui carteira própria. |
| **D5** | Reabertura de oportunidade (`Seção 06`) | Mover negócio `WON`/`LOST` para etapa `OPEN` limpa `closed_at` e `loss_reason`, preserva 100% do histórico e retira o valor de "Vendas ganhas" até novo fechamento. | Bloquear reabertura para Consultores, permitindo apenas a Gerente/Admin. |
| **D6** | Licença do repositório público (`Seção 11`) | Licença **MIT** adotada (`LICENSE` na raiz). | Licença proprietária/reservada. |
