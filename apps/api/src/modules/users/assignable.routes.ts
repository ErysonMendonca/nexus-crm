import type { FastifyInstance } from 'fastify';
import { listAssignableUsers } from '../../shared/scope.js';

export async function registerAssignableUsersRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/users/assignable',
    {
      preValidation: [app.authenticate],
    },
    async (request, reply) => {
      const users = await listAssignableUsers(app.prisma, request.actor!);
      return reply.status(200).send({ data: users });
    },
  );
}
