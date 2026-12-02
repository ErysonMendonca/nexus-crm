export const USER_ROLES = ['ADMIN', 'MANAGER', 'CONSULTANT'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrador',
  MANAGER: 'Gerente',
  CONSULTANT: 'Consultor',
};

export const THEME_PREFERENCES = ['dark', 'light', 'system'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const CUSTOMER_CLASSIFICATIONS = ['LEAD', 'PROSPECT', 'ACTIVE', 'VIP', 'INACTIVE'] as const;
export type CustomerClassification = (typeof CUSTOMER_CLASSIFICATIONS)[number];

export const CUSTOMER_CLASSIFICATION_LABELS: Record<CustomerClassification, string> = {
  LEAD: 'Lead',
  PROSPECT: 'Prospect',
  ACTIVE: 'Cliente ativo',
  VIP: 'VIP',
  INACTIVE: 'Inativo',
};

export const STAGE_TYPES = ['OPEN', 'WON', 'LOST'] as const;
export type StageType = (typeof STAGE_TYPES)[number];

export const STAGE_TYPE_LABELS: Record<StageType, string> = {
  OPEN: 'Em aberto',
  WON: 'Ganho',
  LOST: 'Perdido',
};

export const DEAL_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type DealPriority = (typeof DEAL_PRIORITIES)[number];
export type TaskPriority = DealPriority;

export const DEAL_PRIORITY_LABELS: Record<DealPriority, string> = {
  LOW: 'Baixa',
  MEDIUM: 'Media',
  HIGH: 'Alta',
  URGENT: 'Urgente',
};

export const DEAL_HISTORY_EVENT_TYPES = [
  'CREATED',
  'STAGE_CHANGED',
  'REOPENED',
  'OWNER_CHANGED',
  'ARCHIVED',
  'RESTORED',
] as const;
export type DealHistoryEventType = (typeof DEAL_HISTORY_EVENT_TYPES)[number];

export const INTERACTION_TYPES = ['CALL', 'MEETING', 'EMAIL', 'MESSAGE', 'NOTE'] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

export const INTERACTION_TYPE_LABELS: Record<InteractionType, string> = {
  CALL: 'Ligacao',
  MEETING: 'Reuniao',
  EMAIL: 'E-mail',
  MESSAGE: 'Registro de mensagem',
  NOTE: 'Nota interna',
};

export const TASK_TYPES = ['TASK', 'FOLLOW_UP', 'MEETING', 'REMINDER'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  TASK: 'Tarefa',
  FOLLOW_UP: 'Follow-up',
  MEETING: 'Reuniao',
  REMINDER: 'Lembrete',
};

export const TASK_STATUSES = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELED'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  PENDING: 'Pendente',
  IN_PROGRESS: 'Em andamento',
  COMPLETED: 'Concluida',
  CANCELED: 'Cancelada',
};

export const GOAL_SCOPES = ['INDIVIDUAL', 'TEAM', 'ORGANIZATION'] as const;
export type GoalScope = (typeof GOAL_SCOPES)[number];

export const GOAL_SCOPE_LABELS: Record<GoalScope, string> = {
  INDIVIDUAL: 'Individual',
  TEAM: 'Equipe',
  ORGANIZATION: 'Organizacao',
};

export const AUDIT_ENTITY_TYPES = [
  'AUTH',
  'ORGANIZATION',
  'USER',
  'CUSTOMER',
  'DEAL',
  'PIPELINE_STAGE',
  'INTERACTION',
  'TASK',
  'GOAL',
  'REPORT',
] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];
