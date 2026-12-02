import type { PrismaClient } from '@prisma/client';
import type {
  CreatePipelineStageInput,
  PipelineStageWithCountDto,
  ReorderPipelineStagesInput,
  StageType,
  UpdatePipelineStageInput,
} from '@nexus/shared';
import { Errors } from '../../shared/http-error.js';
import type { ActorContext } from '../../shared/scope.js';
import { recordAuditLog } from '../audit/audit.service.js';

export async function listPipelineStages(
  prisma: PrismaClient,
  organizationId: string,
): Promise<PipelineStageWithCountDto[]> {
  const stages = await prisma.pipelineStage.findMany({
    where: { organizationId },
    include: { _count: { select: { deals: true } } },
    orderBy: { position: 'asc' },
  });

  return stages.map((s) => ({
    id: s.id,
    organizationId: s.organizationId,
    name: s.name,
    position: s.position,
    color: s.color,
    type: s.type as StageType,
    isDefault: s.isDefault,
    dealsCount: s._count.deals,
  }));
}

export async function createPipelineStage(
  prisma: PrismaClient,
  actor: ActorContext,
  input: CreatePipelineStageInput,
  ipAddress: string | null,
): Promise<PipelineStageWithCountDto> {
  const duplicate = await prisma.pipelineStage.findFirst({
    where: { organizationId: actor.organizationId, name: input.name },
    select: { id: true },
  });
  if (duplicate) {
    throw Errors.conflict('Ja existe uma etapa com este nome na organizacao.', [
      { field: 'name', message: 'Nome de etapa ja utilizado.' },
    ]);
  }

  const maxPos = await prisma.pipelineStage.aggregate({
    where: { organizationId: actor.organizationId },
    _max: { position: true },
  });
  const nextPosition = (maxPos._max.position ?? -1) + 1;

  const created = await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.pipelineStage.updateMany({
        where: { organizationId: actor.organizationId, isDefault: true },
        data: { isDefault: false },
      });
    }

    const stage = await tx.pipelineStage.create({
      data: {
        organizationId: actor.organizationId,
        name: input.name,
        color: input.color,
        type: input.type,
        position: nextPosition,
        isDefault: input.isDefault,
      },
      include: { _count: { select: { deals: true } } },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'PIPELINE_STAGE',
      entityId: stage.id,
      action: 'PIPELINE_STAGE_CREATED',
      metadata: { name: stage.name, type: stage.type, color: stage.color },
      ipAddress,
    });

    return stage;
  });

  return {
    id: created.id,
    organizationId: created.organizationId,
    name: created.name,
    position: created.position,
    color: created.color,
    type: created.type as StageType,
    isDefault: created.isDefault,
    dealsCount: created._count.deals,
  };
}

export async function updatePipelineStage(
  prisma: PrismaClient,
  actor: ActorContext,
  stageId: string,
  input: UpdatePipelineStageInput,
  ipAddress: string | null,
): Promise<PipelineStageWithCountDto> {
  const existing = await prisma.pipelineStage.findFirst({
    where: { id: stageId, organizationId: actor.organizationId },
  });
  if (!existing) {
    throw Errors.notFound('Etapa nao encontrada.');
  }

  if (input.name && input.name !== existing.name) {
    const dup = await prisma.pipelineStage.findFirst({
      where: { organizationId: actor.organizationId, name: input.name, id: { not: existing.id } },
      select: { id: true },
    });
    if (dup) {
      throw Errors.conflict('Ja existe outra etapa com este nome.', [
        { field: 'name', message: 'Nome de etapa ja utilizado.' },
      ]);
    }
  }

  if (input.type && input.type !== existing.type) {
    const remainingOfOldType = await prisma.pipelineStage.count({
      where: {
        organizationId: actor.organizationId,
        type: existing.type,
        id: { not: existing.id },
      },
    });
    if (remainingOfOldType === 0) {
      throw Errors.unprocessable(
        `A organizacao deve manter pelo menos uma etapa do tipo ${existing.type}.`,
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.isDefault === true) {
      await tx.pipelineStage.updateMany({
        where: { organizationId: actor.organizationId, isDefault: true, id: { not: existing.id } },
        data: { isDefault: false },
      });
    }

    const saved = await tx.pipelineStage.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
      },
      include: { _count: { select: { deals: true } } },
    });

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'PIPELINE_STAGE',
      entityId: saved.id,
      action: 'PIPELINE_STAGE_UPDATED',
      metadata: { updatedFields: Object.keys(input), name: saved.name, type: saved.type },
      ipAddress,
    });

    return saved;
  });

  return {
    id: updated.id,
    organizationId: updated.organizationId,
    name: updated.name,
    position: updated.position,
    color: updated.color,
    type: updated.type as StageType,
    isDefault: updated.isDefault,
    dealsCount: updated._count.deals,
  };
}

export async function reorderPipelineStages(
  prisma: PrismaClient,
  actor: ActorContext,
  input: ReorderPipelineStagesInput,
  ipAddress: string | null,
): Promise<PipelineStageWithCountDto[]> {
  const existingStages = await prisma.pipelineStage.findMany({
    where: { organizationId: actor.organizationId },
    select: { id: true },
  });

  const existingIds = new Set(existingStages.map((s) => s.id));
  const requestedSet = new Set(input.stageIds);

  if (
    existingIds.size !== requestedSet.size ||
    input.stageIds.some((id) => !existingIds.has(id))
  ) {
    throw Errors.unprocessable(
      'A lista de reordenacao deve conter exatamente todas as etapas da organizacao sem duplicidade.',
    );
  }

  await prisma.$transaction(async (tx) => {
    for (let index = 0; index < input.stageIds.length; index++) {
      await tx.pipelineStage.update({
        where: { id: input.stageIds[index]! },
        data: { position: index },
      });
    }

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'PIPELINE_STAGE',
      entityId: actor.organizationId,
      action: 'PIPELINE_STAGES_REORDERED',
      metadata: { orderedStageIds: input.stageIds },
      ipAddress,
    });
  });

  return listPipelineStages(prisma, actor.organizationId);
}

export async function deletePipelineStage(
  prisma: PrismaClient,
  actor: ActorContext,
  stageId: string,
  transferToStageId: string | undefined,
  ipAddress: string | null,
): Promise<void> {
  const target = await prisma.pipelineStage.findFirst({
    where: { id: stageId, organizationId: actor.organizationId },
  });
  if (!target) {
    throw Errors.notFound('Etapa nao encontrada.');
  }

  const remainingOfType = await prisma.pipelineStage.count({
    where: {
      organizationId: actor.organizationId,
      type: target.type,
      id: { not: target.id },
    },
  });
  if (remainingOfType === 0) {
    throw Errors.unprocessable(
      `Nao e possivel excluir a unica etapa do tipo ${target.type} da organizacao.`,
    );
  }

  const linkedDeals = await prisma.deal.findMany({
    where: { organizationId: actor.organizationId, stageId: target.id },
    select: { id: true, closedAt: true, lossReason: true },
  });

  if (linkedDeals.length > 0 && !transferToStageId) {
    throw Errors.conflict(
      `Esta etapa possui ${linkedDeals.length} negocio(s) vinculado(s). Informe uma etapa de destino para transferir antes de excluir.`,
    );
  }

  let destinationStage: { id: string; name: string; type: string } | null = null;
  if (transferToStageId) {
    if (transferToStageId === target.id) {
      throw Errors.unprocessable('Selecione uma etapa de destino diferente da etapa excluida.');
    }
    destinationStage = await prisma.pipelineStage.findFirst({
      where: { id: transferToStageId, organizationId: actor.organizationId },
      select: { id: true, name: true, type: true },
    });
    if (!destinationStage) {
      throw Errors.unprocessable('Etapa de destino invalida para esta organizacao.');
    }
  }

  const now = new Date();

  await prisma.$transaction(async (tx) => {
    if (linkedDeals.length > 0 && destinationStage) {
      for (const deal of linkedDeals) {
        const nextClosedAt =
          destinationStage.type === 'OPEN' ? null : (deal.closedAt ?? now);
        const nextLossReason =
          destinationStage.type === 'LOST'
            ? (deal.lossReason ?? `Transferido da etapa removida "${target.name}".`)
            : null;

        await tx.deal.update({
          where: {
            organizationId_id: {
              organizationId: actor.organizationId,
              id: deal.id,
            },
          },
          data: {
            stageId: destinationStage.id,
            closedAt: nextClosedAt,
            lossReason: nextLossReason,
          },
        });

        await tx.dealHistory.create({
          data: {
            organizationId: actor.organizationId,
            dealId: deal.id,
            actorId: actor.userId,
            eventType: 'STAGE_CHANGED',
            fromStageId: null,
            toStageId: destinationStage.id,
            note: `Transferido automaticamente da etapa excluida "${target.name}" para "${destinationStage.name}".`,
          },
        });
      }
    }

    // Preserva linhas historicas em deal_history (ON DELETE RESTRICT) anotando o nome da etapa removida
    await tx.dealHistory.updateMany({
      where: { organizationId: actor.organizationId, fromStageId: target.id },
      data: { fromStageId: null },
    });
    await tx.dealHistory.updateMany({
      where: { organizationId: actor.organizationId, toStageId: target.id },
      data: { toStageId: null },
    });

    await tx.pipelineStage.delete({
      where: { id: target.id },
    });

    // Se a etapa removida era padrao, promove a primeira etapa OPEN disponivel
    if (target.isDefault) {
      const nextDefault = await tx.pipelineStage.findFirst({
        where: { organizationId: actor.organizationId, type: 'OPEN' },
        orderBy: { position: 'asc' },
      });
      if (nextDefault) {
        await tx.pipelineStage.update({
          where: { id: nextDefault.id },
          data: { isDefault: true },
        });
      }
    }

    // Normaliza posicoes continuas 0..N-1
    const remaining = await tx.pipelineStage.findMany({
      where: { organizationId: actor.organizationId },
      orderBy: { position: 'asc' },
      select: { id: true },
    });
    for (let i = 0; i < remaining.length; i++) {
      await tx.pipelineStage.update({
        where: { id: remaining[i]!.id },
        data: { position: i },
      });
    }

    await recordAuditLog(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      entityType: 'PIPELINE_STAGE',
      entityId: target.id,
      action: 'PIPELINE_STAGE_DELETED',
      metadata: {
        deletedName: target.name,
        transferredDealsCount: linkedDeals.length,
        transferToStageId: destinationStage?.id ?? null,
      },
      ipAddress,
    });
  });
}
