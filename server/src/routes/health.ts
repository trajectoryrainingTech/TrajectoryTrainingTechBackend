import { Router } from 'express';
import { connectionState } from '../db/connect';
import { env } from '../config/env';

export const healthRouter = Router();

/**
 * Liveness and configuration probe. Reports whether the database is attached
 * without ever exposing a connection string.
 */
healthRouter.get('/', (_req, res) => {
  const database = connectionState();
  const healthy = database.configured ? database.readyState === 'connected' : true;
  res.status(database.configured && !healthy ? 503 : 200).json({
    ok: true,
    data: {
      status: healthy ? 'ok' : 'degraded',
      service: 'trajectory-api',
      environment: env.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      database,
      storageDriver: env.STORAGE_DRIVER,
      mediaMaxBytes: env.MEDIA_MAX_BYTES,
      timestamp: new Date().toISOString(),
    },
  });
});
