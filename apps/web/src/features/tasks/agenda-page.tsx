import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  Pencil,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  DEAL_PRIORITIES,
  DEAL_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TASK_TYPE_LABELS,
  TASK_TYPES,
  type AssignableUserDto,
  type CustomerDto,
  type DataResponse,
  type DealDto,
  type PaginatedResponse,
  type TaskDto,
  type TasksSummaryDto,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/auth-context';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateTimeInTz } from '@/lib/date';
import { TaskFormDialog } from './task-form-dialog';

type TasksListResponse = PaginatedResponse<TaskDto> & { summary: TasksSummaryDto };

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab'];

function getMonthGrid(year: number, monthIndex: number) {
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = firstDay.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells: Array<{ dateKey: string | null; dayNumber: number | null }> = [];
  for (let i = 0; i < startWeekday; i++) {
    cells.push({ dateKey: null, dayNumber: null });
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      dateKey: `${year}-${pad(monthIndex + 1)}-${pad(d)}`,
      dayNumber: d,
    });
  }
  return cells;
}

export function AgendaPage() {
  const { session } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [statusFilter, setStatusFilter] = useState<'OPEN' | 'OVERDUE' | 'COMPLETED' | 'ALL'>('OPEN');
  const [typeFilter, setTypeFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');

  const today = new Date();
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskDto | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const assignableQuery = useQuery({
    queryKey: ['users', 'assignable'],
    queryFn: async () => {
      const res = await apiRequest<DataResponse<AssignableUserDto[]>>('/users/assignable');
      return res.data;
    },
  });

  const customersQuery = useQuery({
    queryKey: ['customers', 'options'],
    queryFn: async () => {
      const res = await apiRequest<PaginatedResponse<CustomerDto>>(
        '/customers?archived=active&pageSize=100',
      );
      return res.data;
    },
  });

  const dealsQuery = useQuery({
    queryKey: ['deals', 'options'],
    queryFn: async () => {
      const res = await apiRequest<PaginatedResponse<DealDto>>(
        '/deals?view=list&archived=active&pageSize=100',
      );
      return res.data;
    },
  });

  const monthStartIso = new Date(Date.UTC(calYear, calMonth, 1, 0, 0, 0)).toISOString();
  const monthEndIso = new Date(Date.UTC(calYear, calMonth + 1, 1, 23, 59, 59)).toISOString();

  const tasksQuery = useQuery({
    queryKey: [
      'tasks',
      { view, statusFilter, typeFilter, priorityFilter, assigneeFilter, calYear, calMonth },
    ],
    queryFn: async () => {
      const params = new URLSearchParams({ pageSize: '200' });
      if (view === 'calendar') {
        params.set('status', 'ALL');
        params.set('from', monthStartIso);
        params.set('to', monthEndIso);
      } else {
        if (statusFilter === 'OVERDUE') {
          params.set('overdueOnly', 'true');
        } else {
          params.set('status', statusFilter);
        }
      }
      if (typeFilter) params.set('type', typeFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      if (assigneeFilter) params.set('assigneeId', assigneeFilter);

      return apiRequest<TasksListResponse>(`/tasks?${params.toString()}`);
    },
  });

  if (!session) return null;

  const timeZone = session.organization.timezone;
  const tasks = tasksQuery.data?.data ?? [];
  const summary = tasksQuery.data?.summary;
  const assignableUsers = assignableQuery.data ?? [];

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const handleToggleComplete = async (task: TaskDto) => {
    setBusyTaskId(task.id);
    const isCompleted = task.status === 'COMPLETED';
    try {
      await apiRequest(`/tasks/${task.id}/${isCompleted ? 'reopen' : 'complete'}`, {
        method: 'POST',
      });
      pushToast({
        variant: 'success',
        title: isCompleted ? 'Tarefa reaberta' : 'Tarefa concluida',
        description: `${task.title} atualizada mantendo o historico.`,
      });
      refreshAll();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Erro ao atualizar tarefa',
        description: err instanceof ApiClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setBusyTaskId(null);
    }
  };

  const monthLabel = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(calYear, calMonth, 1));

  const tasksByDateKey = new Map<string, TaskDto[]>();
  for (const t of tasks) {
    const key = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(t.dueAt));
    const list = tasksByDateKey.get(key) ?? [];
    list.push(t);
    tasksByDateKey.set(key, list);
  }

  const todayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(today);

  const navigateMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Agenda e Tarefas</h1>
          <p className="text-sm text-muted">
            Organize follow-ups, reunioes e lembretes com controle de vencimentos e historico.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border-subtle bg-surface p-1">
            <Button
              size="sm"
              variant={view === 'list' ? 'primary' : 'ghost'}
              onClick={() => setView('list')}
            >
              <List className="h-4 w-4" aria-hidden="true" />
              Lista
            </Button>
            <Button
              size="sm"
              variant={view === 'calendar' ? 'primary' : 'ghost'}
              onClick={() => setView('calendar')}
            >
              <CalendarIcon className="h-4 w-4" aria-hidden="true" />
              Calendario
            </Button>
          </div>

          <Button
            onClick={() => {
              setEditingTask(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nova tarefa
          </Button>
        </div>
      </div>

      {/* Cards Resumo */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-muted">Pendentes</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
                {summary?.pendingCount ?? 0}
              </p>
            </div>
            <Clock className="h-6 w-6 text-brand" aria-hidden="true" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-muted">Vencidas</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-danger">
                {summary?.overdueCount ?? 0}
              </p>
            </div>
            <AlertTriangle className="h-6 w-6 text-danger" aria-hidden="true" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-muted">Concluidas (historico)</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-success">
                {summary?.completedCount ?? 0}
              </p>
            </div>
            <CheckCircle2 className="h-6 w-6 text-success" aria-hidden="true" />
          </CardContent>
        </Card>
      </div>

      {/* Filtros */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-4">
          {view === 'list' ? (
            <Select
              aria-label="Filtrar tarefas por situacao"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'OPEN' | 'OVERDUE' | 'COMPLETED' | 'ALL')
              }
            >
              <option value="OPEN">Pendentes</option>
              <option value="OVERDUE">Vencidas</option>
              <option value="COMPLETED">Concluidas</option>
              <option value="ALL">Todas</option>
            </Select>
          ) : null}

          <Select
            aria-label="Filtrar tarefas por tipo"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">Todos os tipos</option>
            {TASK_TYPES.map((t) => (
              <option key={t} value={t}>
                {TASK_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filtrar tarefas por prioridade"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="">Todas as prioridades</option>
            {DEAL_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {DEAL_PRIORITY_LABELS[p]}
              </option>
            ))}
          </Select>

          {assignableUsers.length > 1 ? (
            <Select
              aria-label="Filtrar tarefas por responsavel"
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
            >
              <option value="">Todos responsaveis</option>
              {assignableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          ) : null}
        </CardContent>
      </Card>

      {/* Conteudo Lista ou Calendario */}
      {tasksQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : view === 'list' ? (
        tasks.length === 0 ? (
          <EmptyState
            icon={<CalendarIcon className="h-5 w-5" aria-hidden="true" />}
            title="Nenhuma tarefa encontrada"
            description="Crie um novo follow-up, reuniao ou lembrete ou ajuste os filtros."
            action={
              <Button
                onClick={() => {
                  setEditingTask(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Agendar tarefa
              </Button>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {tasks.map((task) => {
              const completed = task.status === 'COMPLETED';
              return (
                <Card key={task.id}>
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-semibold ${completed ? 'line-through text-muted' : 'text-ink'}`}
                        >
                          {task.title}
                        </span>
                        <Badge variant="outline">{TASK_TYPE_LABELS[task.type]}</Badge>
                        <Badge
                          variant={
                            task.priority === 'URGENT'
                              ? 'danger'
                              : task.priority === 'HIGH'
                                ? 'warning'
                                : 'secondary'
                          }
                        >
                          {DEAL_PRIORITY_LABELS[task.priority]}
                        </Badge>
                        {task.isOverdue ? <Badge variant="danger">Vencida</Badge> : null}
                        {completed ? (
                          <Badge variant="success">{TASK_STATUS_LABELS[task.status]}</Badge>
                        ) : null}
                      </div>

                      {task.description ? (
                        <p className="text-xs text-muted">{task.description}</p>
                      ) : null}

                      <p className="text-xs text-muted">
                        Prazo:{' '}
                        <strong
                          className={`tabular-nums ${task.isOverdue ? 'text-danger' : 'text-ink'}`}
                        >
                          {formatDateTimeInTz(task.dueAt, timeZone)}
                        </strong>{' '}
                        • Responsavel: {task.assigneeName}
                        {task.customerName ? ` • Cliente: ${task.customerName}` : ''}
                        {task.dealId && task.dealTitle ? (
                          <>
                            {' '}
                            •{' '}
                            <Link
                              to={`/crm/negocios/${task.dealId}`}
                              className="text-brand hover:underline"
                            >
                              {task.dealTitle}
                            </Link>
                          </>
                        ) : null}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        size="sm"
                        variant={completed ? 'outline' : 'primary'}
                        isLoading={busyTaskId === task.id}
                        onClick={() => void handleToggleComplete(task)}
                      >
                        {completed ? (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            Reabrir
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Concluir
                          </>
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Editar ${task.title}`}
                        onClick={() => {
                          setEditingTask(task);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : (
        /* Visao Calendario Mensal */
        <Card>
          <CardContent className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold capitalize text-ink">{monthLabel}</h2>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCalYear(today.getFullYear());
                    setCalMonth(today.getMonth());
                  }}
                >
                  Hoje
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Mes anterior"
                  onClick={() => navigateMonth(-1)}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Proximo mes"
                  onClick={() => navigateMonth(1)}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto pb-1">
              <div className="min-w-[600px] space-y-1.5">
                <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-muted">
                  {WEEKDAYS.map((day) => (
                    <div key={day} className="py-1">
                      {day}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {getMonthGrid(calYear, calMonth).map((cell, idx) => {
                    if (!cell.dateKey) {
                      return (
                        <div key={`empty-${idx}`} className="min-h-[88px] rounded-lg bg-elevated/20" />
                      );
                    }
                    const dayTasks = tasksByDateKey.get(cell.dateKey) ?? [];
                    const isToday = cell.dateKey === todayKey;

                    return (
                      <div
                        key={cell.dateKey}
                        className={`min-h-[96px] rounded-lg border p-1.5 text-left ${
                          isToday
                            ? 'border-brand bg-brand/5'
                            : 'border-border-subtle bg-canvas/50'
                        }`}
                      >
                        <p
                          className={`text-xs font-semibold tabular-nums ${
                            isToday ? 'text-brand' : 'text-muted'
                          }`}
                        >
                          {cell.dayNumber}
                        </p>
                        <div className="mt-1 space-y-1">
                          {dayTasks.slice(0, 3).map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setEditingTask(t);
                                setFormOpen(true);
                              }}
                              className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium cursor-pointer ${
                                t.status === 'COMPLETED'
                                  ? 'bg-success/15 text-success line-through'
                                  : t.isOverdue
                                    ? 'bg-danger/15 text-danger'
                                    : 'bg-brand/15 text-brand'
                              }`}
                              title={t.title}
                            >
                              {t.title}
                            </button>
                          ))}
                          {dayTasks.length > 3 ? (
                            <p className="text-[10px] text-muted">+{dayTasks.length - 3} mais</p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <TaskFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingTask={editingTask}
        assignableUsers={assignableUsers}
        customers={customersQuery.data ?? []}
        deals={dealsQuery.data ?? []}
        canChooseAssignee={session.user.role !== 'CONSULTANT'}
        currentUserId={session.user.id}
        onSaved={refreshAll}
      />
    </div>
  );
}
