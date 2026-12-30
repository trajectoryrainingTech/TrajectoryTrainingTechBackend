import express, { type Express, type RequestHandler } from 'express';
import type { HelmetOptions } from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmetModule from 'helmet';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'node:crypto';
import { env, isAllowedOrigin } from './config/env';
import { logger } from './config/logger';
import { apiRouter } from './routes/index';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

// helmet's package.json `exports` map omits a "types" condition (helmetjs/helmet#414), so
// the default import type-resolves to a non-callable module namespace. Import it statically
// and assert the runtime shape Node's ESM loader gives the package's CommonJS export.
const helmet = helmetModule as unknown as (options?: Readonly<HelmetOptions>) => RequestHandler;

export function createApp(): Express {
  const app = express();

  // Required so rate limiting and IP hashing read the real client address behind
  // the reverse proxy described in DEPLOYMENT.md.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(pinoHttp({ logger, genReqId: () => randomUUID() }));

  app.use(
    helmet({
      // Media is served from this origin and consumed by the site on another.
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
        // A disallowed Origin resolves to `false` (no CORS headers, request still served)
        // rather than an Error, so it can never surface as a masked 500 in the browser.
        if (!origin) {
          callback(null, true);
          return;
        }
        callback(null, isAllowedOrigin(origin));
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

  // Browsers request /favicon.ico unprompted. Answer 204 so it never reaches the JSON
  // 404 handler and never becomes a 500 when the database is unreachable.
  app.get('/favicon.ico', (_req, res) => {
    res.status(204).end();
  });

  app.use(env.API_PREFIX, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
