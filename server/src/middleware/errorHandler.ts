import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodTypeAny, type z } from 'zod';
import { AppError } from '../utils/errors';
import { logger } from '../config/logger';
import { DatabaseNotConfiguredError } from '../db/connect';

/** Validate a request part and replace it with the parsed value. */
export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(AppError.badRequest('Please check the highlighted fields', flattenZod(result.error)));
      return;
    }
    req.body = result.data as z.infer<T>;
    next();
  };
}

export function flattenZod(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

/** Parse anything against a schema, throwing a 400 with field errors when it fails. */
export function parseOrThrow<T extends ZodTypeAny>(
  schema: T,
  value: unknown,
  message = 'Please check the highlighted fields',
): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw AppError.badRequest(message, flattenZod(result.error));
  return result.data as z.infer<T>;
}

/** 404 for unmatched API routes. */
export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    ok: false,
    error: { code: 'NOT_FOUND', message: 'That API route does not exist' },
  });
}

/**
 * Terminal error middleware. Known operational errors keep their shape; unexpected
 * ones are logged with a stack and reported generically.
 */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof DatabaseNotConfiguredError) {
    res.status(503).json({
      ok: false,
      error: {
        code: 'DATABASE_NOT_CONFIGURED',
        message: error.message,
      },
    });
    return;
  }

  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      ok: false,
      error: { code: error.code, message: error.message, fields: error.fields },
    });
    return;
  }

  // Multer rejects oversized or malformed uploads before the handler ever runs.
  const uploadError = error as { name?: string; code?: string };
  if (uploadError?.name === 'MulterError') {
    const isSize = uploadError.code === 'LIMIT_FILE_SIZE';
    res.status(isSize ? 413 : 400).json({
      ok: false,
      error: {
        code: isSize ? 'PAYLOAD_TOO_LARGE' : 'UPLOAD_REJECTED',
        message: isSize
          ? 'That image is larger than the upload limit. Resize it and try again.'
          : 'The upload could not be read. Try a different file.',
      },
    });
    return;
  }

  // Mongoose duplicate key: surface the field, not the driver's message.
  const maybe = error as { code?: unknown; keyValue?: Record<string, unknown> };
  if (maybe?.code === 11000) {
    const field = Object.keys(maybe.keyValue ?? {})[0] ?? 'value';
    res.status(409).json({
      ok: false,
      error: {
        code: 'DUPLICATE_KEY',
        message: `That ${field} is already in use`,
        fields: { [field]: 'Already in use' },
      },
    });
    return;
  }

  logger.error({ err: error }, 'Unhandled request error');
  res.status(500).json({
    ok: false,
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side' },
  });
}
