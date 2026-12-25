import type { FastifyReply } from 'fastify';
import { ZodError } from 'zod';

export class AppError extends Error {
  statusCode: number;
  code: string;
  fieldErrors?: Record<string, string>;

  constructor(statusCode: number, code: string, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function sendError(reply: FastifyReply, err: unknown, requestId: string) {
  if (err instanceof AppError) {
    return reply.status(err.statusCode).send({
      error: {
        code: err.code,
        message: err.message,
        fieldErrors: err.fieldErrors,
        requestId,
      },
    });
  }
  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || 'root';
      fieldErrors[key] = issue.message;
    }
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Please check the highlighted input fields.',
        fieldErrors,
        requestId,
      },
    });
  }
  const msg = err instanceof Error ? err.message : 'Unexpected server error';
  if (msg.includes('UNIQUE constraint failed')) {
    return reply.status(409).send({
      error: {
        code: 'CONFLICT',
        message: 'A record with the same unique identifier already exists.',
        requestId,
      },
    });
  }
  if (msg.includes('CHECK constraint failed')) {
    return reply.status(409).send({
      error: {
        code: 'INVARIANT_VIOLATION',
        message: 'Operation rejected by database integrity constraints.',
        requestId,
      },
    });
  }
  console.error(`[${requestId}] Unhandled API error:`, err);
  return reply.status(500).send({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred.',
      requestId,
    },
  });
}
