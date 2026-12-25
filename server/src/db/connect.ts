import mongoose, { type Connection } from 'mongoose';
import { env } from '../config/env';
import { logger } from '../config/logger';

/**
 * Atlas cold starts and IP allow-list misses throw the first time and succeed on a retry.
 * The in-flight promise is deliberately dropped on failure so a single bad attempt never
 * poisons every later request — the next call opens a fresh connection.
 */
let inFlight: Promise<typeof mongoose> | null = null;

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super('MongoDB is not configured. Set MONGODB_URI in server/.env to enable this endpoint.');
    this.name = 'DatabaseNotConfiguredError';
  }
}

export function isDatabaseConfigured(): boolean {
  return env.databaseConfigured;
}

export async function ensureDB(): Promise<typeof mongoose> {
  if (!env.databaseConfigured) throw new DatabaseNotConfiguredError();
  if (mongoose.connection.readyState === 1) return mongoose;
  if (inFlight) return inFlight;

  inFlight = mongoose
    .connect(env.MONGODB_URI, {
      dbName: env.MONGODB_DB,
      serverSelectionTimeoutMS: 8_000,
      connectTimeoutMS: 8_000,
      socketTimeoutMS: 45_000,
      maxPoolSize: env.isProduction ? 20 : 10,
      // Index changes belong in a deploy step, not on every boot in production.
      autoIndex: !env.isProduction,
    })
    .then((instance) => {
      logger.info({ db: instance.connection.name }, 'MongoDB connected');
      return instance;
    })
    .catch((error: unknown) => {
      inFlight = null;
      logger.error({ err: error }, 'MongoDB connection failed');
      throw error;
    });

  return inFlight;
}

export function getConnection(): Connection {
  return mongoose.connection;
}

/** Roll-up used by /health so a broken database is visible without reading logs. */
export function connectionState(): {
  configured: boolean;
  readyState: string;
  name: string | null;
} {
  const states: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
    99: 'uninitialized',
  };
  return {
    configured: env.databaseConfigured,
    readyState: states[mongoose.connection.readyState] ?? 'unknown',
    name: mongoose.connection.name || null,
  };
}

export async function closeDB(): Promise<void> {
  inFlight = null;
  if (mongoose.connection.readyState !== 0) await mongoose.connection.close(false);
}
