import express, { type Express, type RequestHandler } from 'express';
import type { HelmetOptions } from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { env } from './config/env';
import { logger } from './config/logger';
import { apiRouter } from './routes/index';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

// helmet and pino-http ship CommonJS declarations, and helmet's package.json
// `exports` map omits a "types" condition. A plain `import x from 'pkg'` therefore
// type-resolves to a non-callable module namespace under some toolchains — notably
// Vercel's build-time checker — while resolving to the factory under others
// (helmetjs/helmet#414). Read the runtime export through require() and type it from
// helmet's published options so the build does not depend on that resolution.
const nodeRequire = createRequire(import.meta.url);
const helmet = nodeRequire('helmet') as (options?: Readonly<HelmetOptions>) => RequestHandler;

export function createApp(): Express {
  const app = express();

  // Required so rate limiting and IP hashing read the real client address behind
  // the reverse proxy described in DEPLOYMENT.md.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(pinoHttp({ logger, genReqId: () => randomUUID() }));

  app.use(
    helmet({
      // Media is served from this origin and consumed by the Next.js app on another.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // The API returns JSON and image bytes only; no page needs a CSP here.
      contentSecurityPolicy: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  app.use(
    cors({
      origin(origin, callback) {
        // Same-origin tools and server-to-server calls arrive without an Origin header.
        if (!origin || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} is not allowed`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id'],
      maxAge: 86_400,
    }),
  );

  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: '512kb' }));
  app.use(express.urlencoded({ extended: false, limit: '512kb' }));

  app.use(env.API_PREFIX, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
