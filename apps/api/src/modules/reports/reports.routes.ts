import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { salesReportQuerySchema } from '@nexus/shared';
import { exportSalesReportCsv, getSalesReport } from './reports.service.js';

export async function registerReportRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get(
    '/reports/sales',
    {
      preValidation: [app.authenticate],
      schema: { querystring: salesReportQuerySchema },
    },
    async (request, reply) => {
      const report = await getSalesReport(app.prisma, request.actor!, request.query);
      return reply.status(200).send({ data: report });
    },
  );

  typed.get(
    '/reports/sales/export',
    {
      preValidation: [app.authenticate],
      config: {
        rateLimit: {
          hook: 'preHandler',
          max: 15,
          timeWindow: 60_000,
          keyGenerator: (request) => request.actor?.userId ?? request.ip,
        },
      },
      schema: { querystring: salesReportQuerySchema },
    },
    async (request, reply) => {
      const { filename, csvContent } = await exportSalesReportCsv(
        app.prisma,
        request.actor!,
        request.query,
        request.ip,
      );

      return reply
        .status(200)
        .header('Content-Type', 'text/csv; charset=utf-8')
        .header('Content-Disposition', `attachment; filename="${filename}"`)
        .header('X-Content-Type-Options', 'nosniff')
        .send(csvContent);
    },
  );
}
