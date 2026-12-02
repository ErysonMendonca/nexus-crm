import type { ApiErrorCode, ApiErrorDetail } from '@nexus/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ApiErrorCode;
  public readonly details?: ApiErrorDetail[];

  constructor(
    statusCode: number,
    code: ApiErrorCode,
    message: string,
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const Errors = {
  badRequest: (message: string, details?: ApiErrorDetail[]) =>
    new AppError(400, 'BAD_REQUEST', message, details),
  unauthorized: (message = 'Sessao invalida ou expirada.', code: ApiErrorCode = 'UNAUTHORIZED') =>
    new AppError(401, code, message),
  forbidden: (message = 'Voce nao tem permissao para executar esta acao.', code: ApiErrorCode = 'FORBIDDEN') =>
    new AppError(403, code, message),
  notFound: (message = 'Recurso nao encontrado.') =>
    new AppError(404, 'NOT_FOUND', message),
  conflict: (message: string, details?: ApiErrorDetail[]) =>
    new AppError(409, 'CONFLICT', message, details),
  unprocessable: (
    message: string,
    details?: ApiErrorDetail[],
    code: ApiErrorCode = 'VALIDATION_ERROR',
  ) => new AppError(422, code, message, details),
};
