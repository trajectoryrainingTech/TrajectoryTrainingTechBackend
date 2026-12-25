import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { closeDB, ensureDB } from './db/connect';

async function bootstrap(): Promise<void> {
  const app = createApp();

  // A missing database must not stop the API from booting: read-only routes still
  // serve, and /health reports the degraded state until MONGODB_URI is supplied.
  if (env.databaseConfigured) {
    try {
      await ensureDB();
    } catch (error) {
      logger.error({ err: error }, 'Starting without a database connection; will retry on demand');
    }
  } else {
    logger.warn('MONGODB_URI is not set — running without a database. See server/.env.example');
  }

  const server = app.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, prefix: env.API_PREFIX, env: env.NODE_ENV },
      'Trajectory API listening',
    );
  });

  server.headersTimeout = 65_000;
  server.requestTimeout = 60_000;

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    server.close(() => {
      void closeDB().finally(() => process.exit(0));
    });
    // Do not hang forever on a stuck keep-alive connection.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    logger.error({ err: reason }, 'Unhandled promise rejection');
  });
}

void bootstrap();
