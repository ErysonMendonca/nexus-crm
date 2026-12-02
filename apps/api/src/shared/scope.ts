import type { PrismaClient } from '@prisma/client';
import type { AssignableUserDto, UserRole } from '@nexus/shared';
import { Errors } from './http-error.js';

export interface ActorContext {
  userId: string;
  organizationId: string;
  role: UserRole;
  managerId: string | null;
  /**
   * null = toda a organizacao (ADMIN)
   * string[] = propria equipe (MANAGER: proprio ID + liderados) ou [userId] (CONSULTANT)
   */
  visibleUserIds: string[] | null;
}

export async function resolveActorContext(
  prisma: PrismaClient,
  user: {
    id: string;
    organizationId: string;
    role: string;
    managerId: string | null;
  },
): Promise<ActorContext> {
  const role = user.role as UserRole;

  if (role === 'ADMIN') {
    return {
      userId: user.id,
      organizationId: user.organizationId,
      role,
      managerId: user.managerId,
      visibleUserIds: null,
    };
  }

  if (role === 'MANAGER') {
    const subordinates = await prisma.user.findMany({
      where: {
        organizationId: user.organizationId,
        managerId: user.id,
      },
      select: { id: true },
    });

    // D4: gerente opera carteira propria + equipe supervisionada
    return {
      userId: user.id,
      organizationId: user.organizationId,
      role,
      managerId: user.managerId,
      visibleUserIds: [user.id, ...subordinates.map((s) => s.id)],
    };
  }

  return {
    userId: user.id,
    organizationId: user.organizationId,
    role: 'CONSULTANT',
    managerId: user.managerId,
    visibleUserIds: [user.id],
  };
}

export function canAccessUserScope(actor: ActorContext, ownerId: string): boolean {
  if (actor.visibleUserIds === null) {
    return true;
  }
  return actor.visibleUserIds.includes(ownerId);
}

export function buildOwnerScopeWhere(actor: ActorContext, field: 'ownerId' | 'assigneeId' = 'ownerId') {
  if (actor.visibleUserIds === null) {
    return { organizationId: actor.organizationId };
  }
  return {
    organizationId: actor.organizationId,
    [field]: { in: actor.visibleUserIds },
  };
}

/**
 * RN-07: Valida se um usuario de destino esta ativo, pertence a mesma organizacao
 * e esta dentro do escopo que o ator pode atribuir.
 */
export async function resolveAssignableOwnerId(
  prisma: PrismaClient,
  actor: ActorContext,
  requestedOwnerId?: string,
): Promise<string> {
  const targetId = requestedOwnerId ?? actor.userId;

  if (actor.role === 'CONSULTANT' && targetId !== actor.userId) {
    throw Errors.forbidden('Consultores so podem atribuir registros a si mesmos.');
  }

  if (actor.visibleUserIds !== null && !actor.visibleUserIds.includes(targetId)) {
    throw Errors.forbidden('Voce so pode atribuir registros a usuarios dentro da sua equipe.');
  }

  const targetUser = await prisma.user.findFirst({
    where: {
      id: targetId,
      organizationId: actor.organizationId,
      active: true,
    },
    select: { id: true },
  });

  if (!targetUser) {
    throw Errors.unprocessable(
      'Responsavel invalido: o usuario deve estar ativo e pertencer a mesma organizacao.',
      [{ field: 'ownerId', message: 'Usuario nao encontrado ou inativo nesta organizacao.' }],
    );
  }

  return targetUser.id;
}

export async function listAssignableUsers(
  prisma: PrismaClient,
  actor: ActorContext,
): Promise<AssignableUserDto[]> {
  const users = await prisma.user.findMany({
    where: {
      organizationId: actor.organizationId,
      active: true,
      ...(actor.visibleUserIds !== null ? { id: { in: actor.visibleUserIds } } : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
    orderBy: { name: 'asc' },
  });

  return users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role as AssignableUserDto['role'],
  }));
}
