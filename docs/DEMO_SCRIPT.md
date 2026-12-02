# Nexus CRM — Roteiro de Demonstração (Apresentação e Vídeo)

Roteiro prático de **3 a 4 minutos** para gravação de vídeo curto de portfólio ou demonstração ao vivo para clientes e recrutadores, utilizando o banco recém-semeado (`npm run db:seed`).

---

## Preparação Antes de Gravar

1. Resete e popule o banco para iniciar com dados limpos:
   ```powershell
   Remove-Item -Force -ErrorAction SilentlyContinue apps/api/prisma/dev.db, apps/api/prisma/dev.db-wal, apps/api/prisma/dev.db-shm
   npm run db:migrate:deploy -w @nexus/api
   npm run db:seed
   ```
2. Suba a API e o Frontend:
   ```powershell
   npm run dev:api
   npm run dev:web
   ```
3. Abra `http://localhost:5173` em janela anônima (`1366×768` ou `1440×900`) com tema escuro ativo.

---

## Sequência Cronometrada

### Ato 1 — Acesso Seguro e Visão Executiva (0:00 – 0:45)
1. **Tela de Login (`/login`):** mostrar o visual limpo em modo escuro, mencionar cookies `HttpOnly`, Argon2id e proteção CSRF.
2. Entrar com `admin@horizonte.demo` / `NexusDemo2026!`.
3. **Dashboard (`/dashboard`):**
   - Destacar os 5 KPIs reais em BRL (`Vendas ganhas: R$ 8.400,00`, `Conversão: 66,7%`, `Pipeline aberto: R$ 11.050,00`, `Clientes ativos: 6`, `Meta: 42,0%`).
   - Apontar o selo **`Estimativa`** na projeção linear de faturamento.
   - Mostrar os gráficos Recharts (`Evolução de Vendas Ganhas` e `Distribuição por Etapa do Funil`) e alternar rapidamente o tema **Escuro ↔ Claro** no cabeçalho.

### Ato 2 — Demonstração Principal End-to-End (0:45 – 2:10)
1. **Criar Cliente (`/clientes`):**
   - Clicar em **+ Novo cliente** e cadastrar um contato fictício (ex.: `Marina Costa`, empresa `Clínica Vida Nova`, e-mail `marina@vidanova.exemplo`, telefone `(81) 99888-4400`, classificação `Lead`).
   - Mostrar o feedback instantâneo (toast) e o cliente listado.
2. **Criar Oportunidade (`/crm`):**
   - Clicar em **+ Nova oportunidade**: título `Implantação CRM Clínica Vida Nova`, cliente `Marina Costa`, valor `1200,00` (`R$ 1.200,00`).
   - Confirmar o card criado na coluna `Novo lead` e o aumento imediato do `Pipeline em aberto` (`R$ 11.050,00` → `R$ 12.250,00`).
3. **Movimentar no Kanban (`/crm`):**
   - Arrastar o card para **Proposta** (ou demonstrar o seletor acessível de etapa no próprio card, operável via teclado/mobile).
4. **Registrar Interação e Fechar como Ganho (`/crm/negocios/:id`):**
   - Abrir a ficha da oportunidade, registrar uma interação (`Reunião`: *"Proposta comercial aprovada pela diretoria"*).
   - Alterar a etapa para **Ganho**.
   - Pressionar **`F5`** (reload completo) e comprovar que status `Ganho`, histórico de transições (`Novo lead → Proposta → Ganho`) e interação permanecem persistidos no SQLite.
5. **Reflexo Automático no Dashboard (`/dashboard`):**
   - Retornar ao Dashboard e mostrar que **Vendas ganhas** subiu automaticamente de `R$ 8.400,00` para **`R$ 9.600,00`** (+`R$ 1.200,00`), a conversão e o percentual de meta atualizaram em tempo real.

### Ato 3 — Gestão Comercial, Produtividade e Auditoria (2:10 – 3:05)
1. **Metas (`/metas`):** mostrar metas por Organização, Equipe e Consultor com barra de progresso, selo `Estimativa` e Ranking Comercial.
2. **Equipes (`/equipes`):** destacar a hierarquia Administrador → Gerentes → Consultores e o fluxo de redistribuição segura de carteira.
3. **Agenda (`/agenda`):** alternar entre **Lista** (destacando tarefa vencida em vermelho) e **Calendário** mensal.
4. **Relatórios (`/relatorios`):** comprovar que os totais batem exatamente com o Dashboard (`R$ 9.600,00`) e clicar em **Exportar CSV** (mencionando proteção anti-CSV Injection).
5. **Configurações (`/configuracoes`) e Auditoria (`/auditoria`):** mostrar gestão de etapas do funil e a trilha de auditoria registrando cada ação feita durante a demonstração.

### Ato 4 — Responsividade Mobile e Isolamento Multi-Tenant (3:05 – 3:45)
1. **Mobile (`375×812`):** ativar o modo responsivo no DevTools, abrir o menu lateral (drawer), mostrar `/dashboard` e `/crm` sem quebra ou overflow horizontal da página.
2. **Isolamento Multi-Tenant:** clicar em **Sair**, entrar com `admin@vertice.demo` / `NexusDemo2026!` (Organização 2 — **Vértice Serviços Digitais Ltda**) e demonstrar que nenhum cliente, oportunidade, meta ou log da **Horizonte** aparece ou pode ser acessado.

---

## Encerramento Pós-Demonstração

Após gravar ou apresentar, execute novamente o reset limpo para manter o banco local pronto para a próxima demonstração:
```powershell
Remove-Item -Force -ErrorAction SilentlyContinue apps/api/prisma/dev.db, apps/api/prisma/dev.db-wal, apps/api/prisma/dev.db-shm
npm run db:migrate:deploy -w @nexus/api
npm run db:seed
```
