/**
 * Typed HTTP errors. Anything thrown as an AppError keeps its status code and
 * machine-readable code; everything else becomes a 500 with no internal detail leaked.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly fields?: Record<string, string>;

  constructor(statusCode: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.fields = fields;
  }

  static badRequest(message: string, fields?: Record<string, string>): AppError {
    return new AppError(400, 'BAD_REQUEST', message, fields);
  }

  static unauthorized(message = 'Sign in to continue'): AppError {
    return new AppError(401, 'UNAUTHORIZED', message);
  }

  static forbidden(message = 'Your account does not have access to this action'): AppError {
    return new AppError(403, 'FORBIDDEN', message);
  }

  static notFound(message = 'Not found'): AppError {
    return new AppError(404, 'NOT_FOUND', message);
  }

  static conflict(message: string): AppError {
    return new AppError(409, 'CONFLICT', message);
  }

  static tooLarge(message: string): AppError {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', message);
  }

  static unsupportedMedia(message: string): AppError {
    return new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', message);
  }

  static serviceUnavailable(message: string): AppError {
    return new AppError(503, 'SERVICE_UNAVAILABLE', message);
  }

  static internal(message = 'Something went wrong on our side'): AppError {
    return new AppError(500, 'INTERNAL_ERROR', message);
  }
}
