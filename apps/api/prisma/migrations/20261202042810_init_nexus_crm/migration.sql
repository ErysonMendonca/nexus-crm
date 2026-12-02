-- CreateTable
CREATE TABLE "organizations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'America/Recife',
    "currency" TEXT NOT NULL DEFAULT 'BRL',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "manager_id" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'CONSULTANT',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "token_version" INTEGER NOT NULL DEFAULT 1,
    "theme_preference" TEXT NOT NULL DEFAULT 'dark',
    "last_login_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "users_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "refresh_token_hash" TEXT NOT NULL,
    "user_agent" TEXT,
    "ip_address" TEXT,
    "expires_at" DATETIME NOT NULL,
    "revoked_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "sessions_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "customers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "company_name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "classification" TEXT NOT NULL DEFAULT 'LEAD',
    "notes" TEXT,
    "archived_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "customers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "customers_organization_id_owner_id_fkey" FOREIGN KEY ("organization_id", "owner_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "pipeline_stages" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "color" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "pipeline_stages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "deals" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "expected_close_at" DATETIME,
    "closed_at" DATETIME,
    "loss_reason" TEXT,
    "archived_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "deals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "deals_organization_id_customer_id_fkey" FOREIGN KEY ("organization_id", "customer_id") REFERENCES "customers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "deals_organization_id_owner_id_fkey" FOREIGN KEY ("organization_id", "owner_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "deals_organization_id_stage_id_fkey" FOREIGN KEY ("organization_id", "stage_id") REFERENCES "pipeline_stages" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "deal_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "deal_id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "from_stage_id" TEXT,
    "to_stage_id" TEXT,
    "from_owner_id" TEXT,
    "to_owner_id" TEXT,
    "note" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "deal_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "deal_history_organization_id_deal_id_fkey" FOREIGN KEY ("organization_id", "deal_id") REFERENCES "deals" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "deal_history_organization_id_actor_id_fkey" FOREIGN KEY ("organization_id", "actor_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "deal_history_from_stage_id_fkey" FOREIGN KEY ("from_stage_id") REFERENCES "pipeline_stages" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "deal_history_to_stage_id_fkey" FOREIGN KEY ("to_stage_id") REFERENCES "pipeline_stages" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "deal_history_from_owner_id_fkey" FOREIGN KEY ("from_owner_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "deal_history_to_owner_id_fkey" FOREIGN KEY ("to_owner_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "interactions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "deal_id" TEXT,
    "author_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "occurred_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "interactions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "interactions_organization_id_customer_id_fkey" FOREIGN KEY ("organization_id", "customer_id") REFERENCES "customers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "interactions_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "interactions_organization_id_author_id_fkey" FOREIGN KEY ("organization_id", "author_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "assignee_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "customer_id" TEXT,
    "deal_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" TEXT NOT NULL DEFAULT 'TASK',
    "due_at" DATETIME NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "completed_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "tasks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tasks_organization_id_assignee_id_fkey" FOREIGN KEY ("organization_id", "assignee_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tasks_organization_id_created_by_id_fkey" FOREIGN KEY ("organization_id", "created_by_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tasks_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tasks_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "goals" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "user_id" TEXT,
    "manager_id" TEXT,
    "period_start" DATETIME NOT NULL,
    "period_end" DATETIME NOT NULL,
    "target_cents" INTEGER NOT NULL,
    "archived_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "goals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "goals_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "metadata_json" TEXT NOT NULL,
    "ip_address" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "audit_logs_organization_id_actor_id_fkey" FOREIGN KEY ("organization_id", "actor_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_organization_id_manager_id_active_idx" ON "users"("organization_id", "manager_id", "active");

-- CreateIndex
CREATE INDEX "users_organization_id_role_active_idx" ON "users"("organization_id", "role", "active");

-- CreateIndex
CREATE UNIQUE INDEX "users_organization_id_id_key" ON "users"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_refresh_token_hash_key" ON "sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_revoked_at_expires_at_idx" ON "sessions"("user_id", "revoked_at", "expires_at");

-- CreateIndex
CREATE INDEX "sessions_organization_id_user_id_idx" ON "sessions"("organization_id", "user_id");

-- CreateIndex
CREATE INDEX "customers_organization_id_archived_at_owner_id_created_at_idx" ON "customers"("organization_id", "archived_at", "owner_id", "created_at");

-- CreateIndex
CREATE INDEX "customers_organization_id_archived_at_classification_idx" ON "customers"("organization_id", "archived_at", "classification");

-- CreateIndex
CREATE UNIQUE INDEX "customers_organization_id_id_key" ON "customers"("organization_id", "id");

-- CreateIndex
CREATE INDEX "pipeline_stages_organization_id_position_idx" ON "pipeline_stages"("organization_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "pipeline_stages_organization_id_id_key" ON "pipeline_stages"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "pipeline_stages_organization_id_name_key" ON "pipeline_stages"("organization_id", "name");

-- CreateIndex
CREATE INDEX "deals_organization_id_archived_at_stage_id_owner_id_idx" ON "deals"("organization_id", "archived_at", "stage_id", "owner_id");

-- CreateIndex
CREATE INDEX "deals_organization_id_archived_at_closed_at_owner_id_idx" ON "deals"("organization_id", "archived_at", "closed_at", "owner_id");

-- CreateIndex
CREATE INDEX "deals_organization_id_customer_id_archived_at_idx" ON "deals"("organization_id", "customer_id", "archived_at");

-- CreateIndex
CREATE UNIQUE INDEX "deals_organization_id_id_key" ON "deals"("organization_id", "id");

-- CreateIndex
CREATE INDEX "deal_history_organization_id_deal_id_created_at_idx" ON "deal_history"("organization_id", "deal_id", "created_at");

-- CreateIndex
CREATE INDEX "interactions_organization_id_customer_id_occurred_at_idx" ON "interactions"("organization_id", "customer_id", "occurred_at");

-- CreateIndex
CREATE INDEX "interactions_organization_id_deal_id_occurred_at_idx" ON "interactions"("organization_id", "deal_id", "occurred_at");

-- CreateIndex
CREATE INDEX "tasks_organization_id_assignee_id_status_due_at_idx" ON "tasks"("organization_id", "assignee_id", "status", "due_at");

-- CreateIndex
CREATE INDEX "tasks_organization_id_due_at_status_idx" ON "tasks"("organization_id", "due_at", "status");

-- CreateIndex
CREATE INDEX "goals_organization_id_archived_at_scope_period_start_period_end_idx" ON "goals"("organization_id", "archived_at", "scope", "period_start", "period_end");

-- CreateIndex
CREATE INDEX "audit_logs_organization_id_created_at_idx" ON "audit_logs"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_organization_id_entity_type_entity_id_created_at_idx" ON "audit_logs"("organization_id", "entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_organization_id_actor_id_created_at_idx" ON "audit_logs"("organization_id", "actor_id", "created_at");

-- ============================================================================
-- Nexus CRM — Restricoes adicionais de integridade SQLite (Multi-tenant e RN)
-- ============================================================================

-- D2: E-mail unico (case-insensitive) entre clientes ativos da mesma organizacao
CREATE UNIQUE INDEX "customers_org_active_email_ux"
ON "customers" ("organization_id", lower("email"))
WHERE "email" IS NOT NULL AND "archived_at" IS NULL;

-- RN-02: Valores monetarios nao negativos em oportunidades
CREATE TRIGGER "deals_amount_non_negative_insert"
BEFORE INSERT ON "deals"
WHEN NEW."amount_cents" < 0
BEGIN
    SELECT RAISE(ABORT, 'CHECK_FAILED: deals.amount_cents must be >= 0');
END;

CREATE TRIGGER "deals_amount_non_negative_update"
BEFORE UPDATE ON "deals"
WHEN NEW."amount_cents" < 0
BEGIN
    SELECT RAISE(ABORT, 'CHECK_FAILED: deals.amount_cents must be >= 0');
END;

-- RN-02 / RF-08: Metas com valor positivo e periodo coerente
CREATE TRIGGER "goals_valid_insert"
BEFORE INSERT ON "goals"
WHEN NEW."target_cents" <= 0 OR NEW."period_end" < NEW."period_start"
BEGIN
    SELECT RAISE(ABORT, 'CHECK_FAILED: goals must have target_cents > 0 and period_end >= period_start');
END;

CREATE TRIGGER "goals_valid_update"
BEFORE UPDATE ON "goals"
WHEN NEW."target_cents" <= 0 OR NEW."period_end" < NEW."period_start"
BEGIN
    SELECT RAISE(ABORT, 'CHECK_FAILED: goals must have target_cents > 0 and period_end >= period_start');
END;

-- RN-01: Integridade cross-organization para FKs opcionais (users.manager_id)
CREATE TRIGGER "users_manager_same_org_insert"
BEFORE INSERT ON "users"
WHEN NEW."manager_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "users" m
    WHERE m."id" = NEW."manager_id" AND m."organization_id" = NEW."organization_id"
)
BEGIN
    SELECT RAISE(ABORT, 'CROSS_ORG_VIOLATION: users.manager_id must belong to the same organization');
END;

CREATE TRIGGER "users_manager_same_org_update"
BEFORE UPDATE ON "users"
WHEN NEW."manager_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "users" m
    WHERE m."id" = NEW."manager_id" AND m."organization_id" = NEW."organization_id"
)
BEGIN
    SELECT RAISE(ABORT, 'CROSS_ORG_VIOLATION: users.manager_id must belong to the same organization');
END;

-- RN-01: Integridade cross-organization para interactions.deal_id
CREATE TRIGGER "interactions_deal_same_org_insert"
BEFORE INSERT ON "interactions"
WHEN NEW."deal_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "deals" d
    WHERE d."id" = NEW."deal_id"
      AND d."organization_id" = NEW."organization_id"
      AND d."customer_id" = NEW."customer_id"
)
BEGIN
    SELECT RAISE(ABORT, 'CROSS_ORG_VIOLATION: interactions.deal_id must belong to same org and customer');
END;

-- RN-01: Integridade cross-organization para tasks.customer_id e tasks.deal_id
CREATE TRIGGER "tasks_links_same_org_insert"
BEFORE INSERT ON "tasks"
WHEN (NEW."customer_id" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "customers" c WHERE c."id" = NEW."customer_id" AND c."organization_id" = NEW."organization_id"
     ))
  OR (NEW."deal_id" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "deals" d WHERE d."id" = NEW."deal_id" AND d."organization_id" = NEW."organization_id"
     ))
BEGIN
    SELECT RAISE(ABORT, 'CROSS_ORG_VIOLATION: task links must belong to the same organization');
END;

CREATE TRIGGER "tasks_links_same_org_update"
BEFORE UPDATE ON "tasks"
WHEN (NEW."customer_id" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "customers" c WHERE c."id" = NEW."customer_id" AND c."organization_id" = NEW."organization_id"
     ))
  OR (NEW."deal_id" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "deals" d WHERE d."id" = NEW."deal_id" AND d."organization_id" = NEW."organization_id"
     ))
BEGIN
    SELECT RAISE(ABORT, 'CROSS_ORG_VIOLATION: task links must belong to the same organization');
END;

-- RN-01: Integridade cross-organization para goals.user_id e goals.manager_id
CREATE TRIGGER "goals_links_same_org_insert"
BEFORE INSERT ON "goals"
WHEN (NEW."user_id" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "users" u WHERE u."id" = NEW."user_id" AND u."organization_id" = NEW."organization_id"
     ))
  OR (NEW."manager_id" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "users" m WHERE m."id" = NEW."manager_id" AND m."organization_id" = NEW."organization_id"
     ))
BEGIN
    SELECT RAISE(ABORT, 'CROSS_ORG_VIOLATION: goal target user/manager must belong to the same organization');
END;

CREATE TRIGGER "goals_links_same_org_update"
BEFORE UPDATE ON "goals"
WHEN (NEW."user_id" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "users" u WHERE u."id" = NEW."user_id" AND u."organization_id" = NEW."organization_id"
     ))
  OR (NEW."manager_id" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "users" m WHERE m."id" = NEW."manager_id" AND m."organization_id" = NEW."organization_id"
     ))
BEGIN
    SELECT RAISE(ABORT, 'CROSS_ORG_VIOLATION: goal target user/manager must belong to the same organization');
END;
