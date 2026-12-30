import 'dotenv/config';
import { z } from 'zod';

/**
 * Origins that may always call the API with credentials, regardless of the
 * CORS_ORIGINS value the host injects. These are the deployed site origins, so a
 * missing or partial CORS_ORIGINS in the host UI can never lock the site out.
 */
const BUILT_IN_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:3000',
  'https://trajectorytraining.org',
  'https://www.trajectorytraining.org',
  'https://trajectory-training-tech-wyqz.vercel.app',
] as const;

/**
 * Environment contract. The server refuses to start with a broken configuration
 * rather than failing later inside a request handler.
 *
 * MONGODB_URI is optional on purpose: the app boots in a "database not attached"
 * state so the public site can be built and previewed before Atlas access exists.
 * Write endpoints answer 503 until a real URI is supplied.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_PREFIX: z.string().default('/api'),

  MONGODB_URI: z.string().default(''),
  MONGODB_DB: z.string().default('trajectory'),

  JWT_ACCESS_SECRET: z.string().min(32).default('dev-only-access-secret-change-me-32chars'),
  JWT_REFRESH_SECRET: z.string().min(32).default('dev-only-refresh-secret-change-me-32chars'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL: z.string().default('7d'),
  COOKIE_DOMAIN: z.string().default(''),
  COOKIE_SECURE: z
    .string()
    .default('false')
    .transform((value) => value === 'true'),

  CORS_ORIGINS: z.string().default(''),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(180),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(8),
  LOGIN_LOCKOUT_THRESHOLD: z.coerce.number().int().positive().default(5),
  LOGIN_LOCKOUT_MINUTES: z.coerce.number().int().positive().default(15),

  MEDIA_MAX_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  GRIDFS_BUCKET: z.string().default('media'),
  ALLOWED_IMAGE_MIME: z
    .string()
    .default('image/jpeg,image/png,image/webp,image/avif,image/gif'),

  // Media lives in MongoDB GridFS only — no S3, Cloudinary or other third-party storage.
  STORAGE_DRIVER: z.enum(['gridfs']).default('gridfs'),

  ADMIN_SEED_EMAIL: z.string().email().default('admin@trajectorytraining.org'),
  ADMIN_SEED_PASSWORD: z.string().min(8).default('change-me-strong-password'),
  ADMIN_SEED_NAME: z.string().default('Site Administrator'),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  PUBLIC_SITE_URL: z.string().default('https://trajectorytraining.org'),

  /**
   * Optional on-demand refresh hook. When both are set the server pings the site's
   * revalidate endpoint after a publish so cached public content refreshes immediately
   * instead of waiting for its next refresh window.
   */
  REVALIDATE_URL: z.string().default(''),
  REVALIDATE_SECRET: z.string().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
  // Throw instead of exiting the process: the long-running entry still fails fast on boot.
  throw new Error(`Invalid environment configuration:\n${details}`);
}

const raw = parsed.data;

/** A URI is only usable once the Atlas placeholders have been replaced. */
const databaseConfigured =
  raw.MONGODB_URI.length > 0 && !raw.MONGODB_URI.includes('<user>') && !raw.MONGODB_URI.includes('<cluster>');

export const env = {
  ...raw,
  // The session cookie must be shared with the site in production. Default to the
  // apex domain (leading dot) so a host that omits COOKIE_DOMAIN still scopes the
  // cookie to .trajectorytraining.org instead of the API host only.
  COOKIE_DOMAIN:
    raw.COOKIE_DOMAIN || (raw.NODE_ENV === 'production' ? '.trajectorytraining.org' : ''),
  isProduction: raw.NODE_ENV === 'production',
  isTest: raw.NODE_ENV === 'test',
  databaseConfigured,
  corsOrigins: Array.from(
    new Set<string>([
      ...BUILT_IN_CORS_ORIGINS,
      ...raw.CORS_ORIGINS.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ]),
  ),
  allowedImageMime: raw.ALLOWED_IMAGE_MIME.split(',')
    .map((value) => value.trim())
    .filter(Boolean),
} as const;

export type Env = typeof env;

/**
 * Exact-match CORS check shared by the CORS middleware and the error handlers, so both
 * agree on which Origin may read a response. Never a wildcard: the allow-list is the
 * built-in deployed origins plus anything the host adds via CORS_ORIGINS.
 */
export function isAllowedOrigin(origin: string | undefined): origin is string {
  return typeof origin === 'string' && origin.length > 0 && env.corsOrigins.includes(origin);
}

/** Guard used by write routes so a missing database produces a clear 503, not a stack trace. */
export function assertDatabaseConfigured(): void {
  if (!databaseConfigured) {
    const error = new Error(
      'MongoDB is not configured. Set MONGODB_URI in server/.env to enable this endpoint.',
    );
    error.name = 'DatabaseNotConfiguredError';
    throw error;
  }
}
