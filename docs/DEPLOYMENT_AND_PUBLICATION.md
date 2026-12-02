# Nexus CRM — Viabilidade de Deploy Gratuito (R$ 0) e Checklist de Publicação

Este documento reúne o parecer técnico sobre opções de hospedagem gratuita (`R$ 0`) para demonstração online futura do Nexus CRM e o checklist final de publicação para portfólio (GitHub, Workana, 99Freelas e LinkedIn).

---

## 1. Parecer Técnico: Deploy Gratuito (R$ 0)

No ambiente local, o Nexus CRM foi projetado para rodar integralmente com SQLite em arquivo local (`WAL` + `PRAGMA foreign_keys = ON`) e investimento `R$ 0`, sem Docker nem serviços pagos. Para expor uma **demonstração pública online** mantendo custo zero, há uma restrição arquitetural importante a considerar: **servidores Node.js em planos gratuitos de PaaS geralmente utilizam sistema de arquivos efêmero** (o arquivo `.db` local é apagado a cada restart ou sleep da instância).

### Opções Avaliadas (Custo R$ 0)

| Componente | Opção Recomendada (Gratuita) | Pontos Fortes | Limitações do Plano Gratuito |
| :--- | :--- | :--- | :--- |
| **Frontend (`@nexus/web`)** | **Cloudflare Pages** ou **Vercel** | CDN global, HTTPS nativo, build automático via GitHub, zero custo para projetos pessoais. | Requer apontar `VITE_API_URL` ou configurar proxy/CORS com `SameSite=None; Secure` se a API estiver em domínio distinto. |
| **Backend (`@nexus/api`)** | **Render (Web Service Free)** ou **Koyeb (Free)** | Suporte nativo a Node.js 22/24, deploy direto do GitHub, HTTPS gerenciado. | Hiberna após ~15 min de inatividade (cold start de 20–50s); disco local **efêmero**. |
| **Banco de Dados (Produção Demo)** | **Neon** ou **Supabase** (PostgreSQL Free) — ou **Turso** (libSQL/SQLite Free) | Persistência real fora do container efêmero, backups básicos e limite folgado para portfólio. | Exige adaptar o `datasource` do Prisma (`sqlite` → `postgresql` ou adapter `@prisma/adapter-libsql`) e converter as constraints/triggers SQLite da migration inicial para sintaxe PostgreSQL caso migre para Postgres. |

### Estratégia Recomendada para Publicação Online Futura
1. **Curto prazo (menor esforço, zero alteração de código):** publicar o código completo no GitHub com o `README.md`, as capturas reais em `docs/assets/` e vídeo curto seguindo [docs/DEMO_SCRIPT.md](./DEMO_SCRIPT.md). Isso já garante portfólio verificável em 100% sem risco de cold start ou expiração de free tier.
2. **Médio prazo (demo online permanente a R$ 0):**
   - **Frontend** na **Cloudflare Pages** (ou **Vercel**);
   - **API** no **Render** (ou **Koyeb**) rodando com `COOKIE_SAME_SITE=none` e `COOKIE_SECURE=true` (ou domínio unificado via reverse proxy da Cloudflare para manter cookies `SameSite=Lax` first-party);
   - **Banco** em **Neon PostgreSQL (Free)** — migrando o `provider` Prisma de `sqlite` para `postgresql` (substituindo os triggers SQLite por `CHECK` constraints nativas do Postgres, mantendo 100% das chaves compostas multi-tenant) — e adicionando um job periódico opcional para resetar os dados de demonstração fictícios.

---

## 2. Checklist Final de Publicação (GitHub e Portfólio)

### Repositório Git e Segurança
- [x] Arquivo `LICENSE` (MIT) presente na raiz do repositório.
- [x] `.gitignore` protege `.env`, `apps/api/.env`, bancos locais (`*.db`, `*.db-wal`, `*.db-shm`), `node_modules/`, `dist/` e arquivos temporários.
- [x] Nenhum segredo real, chave privada ou dado de cliente real existe no código ou na documentação.
- [x] Todos os dados do seed (`apps/api/prisma/seed.ts`) e das capturas (`docs/assets/`) são exclusivamente fictícios.
- [x] `npm run lint`, `npm run typecheck`, `npm test` (51/51) e `npm run build` validados sem erros.
- [x] Identidade Git configurada (`Eryson Marcos`) e branch `main` publicada no GitHub (`https://github.com/ErysonMendonca/nexus-crm`).

### Divulgação Profissional (LinkedIn, Workana e 99Freelas)
- **Título sugerido:** *Nexus CRM — SaaS de Gestão Comercial Multi-Tenant (React, TypeScript, Node.js, Fastify, Prisma e SQLite)*
- **Capa visual:** usar `docs/assets/dashboard-dark.png` (e carrossel com `dashboard-light.png`, `kanban-dark.png`, `goals-dark.png` e `mobile-dashboard-dark.png`).
- **Destaques técnicos para descrição:**
  - Arquitetura monorepo (`npm workspaces`) com código 100% tipado em TypeScript estrito (`shared`, `api`, `web`);
  - 12 módulos completos: Autenticação segura (Argon2id + sessões revogáveis + CSRF), Dashboard com Recharts, Clientes, Kanban (`dnd-kit` + movimentação acessível por teclado), Interações, Equipes, Metas/Ranking, Agenda/Calendário, Relatórios com exportação CSV protegida contra CSV Injection, Configurações de funil e Auditoria;
  - Isolamento multi-tenant garantido tanto na API quanto por chaves estrangeiras compostas no banco de dados;
  - 51 testes automatizados (unitários, integração, banco e matriz de segurança/isolamento).
