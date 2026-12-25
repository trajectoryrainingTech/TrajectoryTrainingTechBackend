import pino, { type Logger } from 'pino';
import { env } from './env';

/**
 * Single logger instance for the API. Human-readable in development,
 * newline-delimited JSON in production so log collectors can parse it.
 */
export const logger: Logger = pino({
  level: env.isTest ? 'silent' : env.LOG_LEVEL,
  base: { service: 'trajectory-api', env: env.NODE_ENV },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'password',
      '*.password',
      '*.passwordHash',
      'refreshToken',
    ],
    censor: '[redacted]',
  },
  // No pretty transport in production (raw JSON for log collectors) or in tests,
  // where a worker thread would only slow the suite down.
  transport:
    env.isProduction || env.isTest
      ? undefined
      : { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } },
});
