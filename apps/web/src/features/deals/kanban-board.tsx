import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { Link } from 'react-router-dom';
import { Calendar, GripVertical, User } from 'lucide-react';
import {
  DEAL_PRIORITY_LABELS,
  formatCentsToBRL,
  type DealDto,
  type DealPriority,
  type KanbanBoardDto,
  type KanbanColumnDto,
  type PipelineStageDto,
} from '@nexus/shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { formatDateInTz } from '@/lib/date';

function priorityVariant(priority: DealPriority) {
  switch (priority) {
    case 'URGENT':
      return 'danger';
    case 'HIGH':
      return 'warning';
    case 'MEDIUM':
      return 'secondary';
    default:
      return 'outline';
  }
}

interface DealCardBodyProps {
  deal: DealDto;
  stages: PipelineStageDto[];
  timeZone: string;
  isMoving: boolean;
  onRequestMove: (deal: DealDto, targetStage: PipelineStageDto) => void;
  dragHandleProps?: Record<string, unknown>;
  isOverlay?: boolean;
}

function DealCardBody({
  deal,
  stages,
  timeZone,
  isMoving,
  onRequestMove,
  dragHandleProps,
  isOverlay = false,
}: DealCardBodyProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-border-subtle bg-surface p-3.5 shadow-xs transition-colors',
        isOverlay ? 'ring-2 ring-brand shadow-xl' : 'hover:border-brand/50',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <Link
          to={`/crm/negocios/${deal.id}`}
          className="line-clamp-2 text-sm font-semibold text-ink hover:text-brand"
        >
          {deal.title}
        </Link>
        {!isOverlay ? (
          <button
            type="button"
            aria-label={`Arrastar ${deal.title}`}
            title="Arrastar para outra etapa"
            className="shrink-0 cursor-grab rounded p-1 text-muted hover:bg-elevated hover:text-ink active:cursor-grabbing"
            {...dragHandleProps}
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <p className="mt-1 truncate text-xs text-muted">
        {deal.customerName}
        {deal.customerCompanyName ? ` • ${deal.customerCompanyName}` : ''}
      </p>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-sm font-bold tabular-nums text-ink">
          {formatCentsToBRL(deal.amountCents)}
        </span>
        <Badge variant={priorityVariant(deal.priority)}>
          {DEAL_PRIORITY_LABELS[deal.priority]}
        </Badge>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/70 pt-2 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1 truncate">
          <User className="h-3 w-3 shrink-0" aria-hidden="true" />
          {deal.ownerName}
        </span>
        {deal.expectedCloseAt ? (
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
            {formatDateInTz(deal.expectedCloseAt, timeZone)}
          </span>
        ) : null}
      </div>

      {/* Alternativa acessivel de movimentacao sem arrastar (teclado / mobile) */}
      {!isOverlay ? (
        <div className="relative mt-2.5">
          <label className="sr-only" htmlFor={`move-deal-${deal.id}`}>
            Mover {deal.title} para etapa
          </label>
          <select
            id={`move-deal-${deal.id}`}
            aria-label={`Mover ${deal.title} para etapa`}
            value={deal.stageId}
            disabled={isMoving}
            onChange={(e) => {
              const target = stages.find((s) => s.id === e.target.value);
              if (target && target.id !== deal.stageId) {
                onRequestMove(deal, target);
              }
            }}
            className="h-8 w-full min-w-0 rounded-lg border border-border-subtle bg-canvas px-2 text-xs text-ink disabled:opacity-50"
          >
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                Etapa: {s.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </div>
  );
}

function DraggableDealCard({
  deal,
  stages,
  timeZone,
  isMoving,
  onRequestMove,
}: {
  deal: DealDto;
  stages: PipelineStageDto[];
  timeZone: string;
  isMoving: boolean;
  onRequestMove: (deal: DealDto, targetStage: PipelineStageDto) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: deal.id,
    data: { deal },
  });

  return (
    <div ref={setNodeRef} className={cn(isDragging && 'opacity-40')}>
      <DealCardBody
        deal={deal}
        stages={stages}
        timeZone={timeZone}
        isMoving={isMoving}
        onRequestMove={onRequestMove}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

function DroppableKanbanColumn({
  column,
  stages,
  timeZone,
  movingDealId,
  onRequestMove,
}: {
  column: KanbanColumnDto;
  stages: PipelineStageDto[];
  timeZone: string;
  movingDealId: string | null;
  onRequestMove: (deal: DealDto, targetStage: PipelineStageDto) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: column.stage.id,
    data: { stage: column.stage },
  });

  return (
    <section
      ref={setNodeRef}
      aria-label={`Coluna ${column.stage.name}`}
      className={cn(
        'flex w-72 shrink-0 flex-col rounded-xl border bg-elevated/40 transition-colors',
        isOver ? 'border-brand ring-2 ring-brand/40' : 'border-border-subtle',
      )}
    >
      <header className="border-b border-border-subtle p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: column.stage.color }}
              aria-hidden="true"
            />
            <h2 className="truncate text-sm font-semibold text-ink">{column.stage.name}</h2>
          </div>
          <Badge variant="outline" className="tabular-nums">
            {column.count}
          </Badge>
        </div>
        <p className="mt-1.5 text-xs font-semibold tabular-nums text-muted">
          {formatCentsToBRL(column.totalAmountCents)}
        </p>
      </header>

      <div className="flex flex-1 flex-col gap-2.5 p-3 min-h-[220px]">
        {column.deals.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border-subtle/70 p-4 text-center text-xs text-muted">
            Nenhum negocio nesta etapa
          </div>
        ) : (
          column.deals.map((deal) => (
            <DraggableDealCard
              key={deal.id}
              deal={deal}
              stages={stages}
              timeZone={timeZone}
              isMoving={movingDealId === deal.id}
              onRequestMove={onRequestMove}
            />
          ))
        )}
      </div>
    </section>
  );
}

interface KanbanBoardProps {
  board: KanbanBoardDto;
  timeZone: string;
  movingDealId: string | null;
  onRequestMove: (deal: DealDto, targetStage: PipelineStageDto) => void;
}

export function KanbanBoard({
  board,
  timeZone,
  movingDealId,
  onRequestMove,
}: KanbanBoardProps) {
  const [activeDeal, setActiveDeal] = useState<DealDto | null>(null);
  const stages = board.columns.map((c) => c.stage);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const handleDragStart = (event: DragStartEvent) => {
    const deal = event.active.data.current?.deal as DealDto | undefined;
    if (deal) setActiveDeal(deal);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const deal = event.active.data.current?.deal as DealDto | undefined;
    const overStageId = event.over?.id ? String(event.over.id) : null;
    setActiveDeal(null);

    if (!deal || !overStageId || overStageId === deal.stageId) return;
    const targetStage = stages.find((s) => s.id === overStageId);
    if (targetStage) {
      onRequestMove(deal, targetStage);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveDeal(null)}
    >
      <div className="relative w-full max-w-full overflow-x-auto pb-4">
        <div className="flex w-max min-w-full gap-4">
          {board.columns.map((column) => (
            <DroppableKanbanColumn
              key={column.stage.id}
              column={column}
              stages={stages}
              timeZone={timeZone}
              movingDealId={movingDealId}
              onRequestMove={onRequestMove}
            />
          ))}
        </div>
      </div>

      <DragOverlay>
        {activeDeal ? (
          <div className="w-64">
            <DealCardBody
              deal={activeDeal}
              stages={stages}
              timeZone={timeZone}
              isMoving={false}
              onRequestMove={() => {}}
              isOverlay
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
