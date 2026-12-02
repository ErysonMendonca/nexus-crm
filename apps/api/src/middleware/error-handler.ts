import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import type { ApiErrorDetail, ApiErrorResponse } from '@nexus/shared';
import { AppError } from '../shared/http-error.js';

export function globalErrorHandler(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  const requestId = request.id;

  if (error instanceof AppError) {
    const body: ApiErrorResponse = {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
        requestId,
      },
    };
    reply.status(error.statusCode).send(body);
    return;
  }

  if (hasZodFastifySchemaValidationErrors(error)) {
    const details: ApiErrorDetail[] = error.validation.map((issue) => ({
      field: issue.instancePath ? issue.instancePath.replace(/^\//, '').replace(/\//g, '.') : undefined,
      message: issue.message ?? 'Valor invalido.',
    }));
    const body: ApiErrorResponse = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Os dados informados sao invalidos.',
        details,
        requestId,
      },
    };
    reply.status(422).send(body);
    return;
  }

  if (error instanceof ZodError) {
    const details: ApiErrorDetail[] = error.issues.map((issue) => ({
      field: issue.path.join('.') || undefined,
      message: issue.message,
    }));
    const body: ApiErrorResponse = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Os dados informados sao invalidos.',
        details,
        requestId,
      },
    };
    reply.status(422).send(body);
    return;
  }

  if ('statusCode' in error && error.statusCode === 429) {
    const body: ApiErrorResponse = {
      error: {
        code: 'RATE_LIMITED',
        message: 'Muitas tentativas em curto intervalo. Aguarde alguns instantes e tente novamente.',
        requestId,
      },
    };
    reply.status(429).send(body);
    return;
  }

  if ('statusCode' in error && error.statusCode === 400) {
    const body: ApiErrorResponse = {
      error: {
        code: 'BAD_REQUEST',
        message: 'Requisicao malformada.',
        requestId,
      },
    };
    reply.status(400).send(body);
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      const body: ApiErrorResponse = {
        error: {
          code: 'CONFLICT',
          message: 'Ja existe um registro com os mesmos dados unicos informados.',
          requestId,
        },
      };
      reply.status(409).send(body);
      return;
    }
    if (error.code === 'P2003') {
      const body: ApiErrorResponse = {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Vinculo referencial invalido ou registro protegido por dependencias.',
          requestId,
        },
      };
      reply.status(422).send(body);
      return;
    }
  }

  request.log.error({ err: error }, 'Unhandled application error');

  const body: ApiErrorResponse = {
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Ocorreu um erro interno inesperado.',
      requestId,
    },
  };
  reply.status(500).send(body);
}
