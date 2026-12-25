import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { ensureDB } from '../db/connect';
import { AdminUserModel, AuditLogModel, RefreshTokenModel } from '../models/identity';
import { AppError } from '../utils/errors';
import { hashIp, randomToken, sha256Hex } from '../utils/http';
import {
  ACCESS_COOKIE,
  CSRF_COOKIE,
  REFRESH_COOKIE,
  signAccessToken,
  type AdminPrincipal,
} from '../middleware/auth';
import type { AdminRole } from '@trajectory/shared';
import type { CookieOptions, Response } from 'express';

const BCRYPT_ROUNDS = 12;

/** `15m` / `7d` / `12h` / `30s` → milliseconds. */
export function parseTtlToMs(ttl: string): number {
  const match = /^(\d+)\s*([smhd])$/.exec(ttl.trim());
  if (!match) throw new Error(`Unsupported duration "${ttl}" — use a value like 15m, 12h or 7d`);
  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return amount * (multipliers[unit as string] ?? 1000);
}

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

export interface RequestMeta {
  ip: string;
  userAgent: string;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function recordAudit(entry: {
  actorId?: string | null;
  actorEmail?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  outcome?: 'success' | 'failure';
  meta?: RequestMeta;
  detail?: Record<string, unknown>;
}): Promise<void> {
  try {
    await AuditLogModel.create({
      actorId: entry.actorId ?? null,
      actorEmail: entry.actorEmail ?? '',
      action: entry.action,
      entityType: entry.entityType ?? '',
      entityId: entry.entityId ?? '',
      outcome: entry.outcome ?? 'success',
      ipHash: hashIp(entry.meta?.ip),
      userAgent: entry.meta?.userAgent?.slice(0, 300) ?? '',
      detail: entry.detail ?? {},
    });
  } catch (error) {
    // Audit failures must never break the request they describe, but they must be loud.
    logger.error({ err: error, action: entry.action }, 'Failed to write audit entry');
  }
}

function issueAccessToken(user: {
  _id: unknown;
  email: string;
  role: string;
  tokenVersion: number;
}): { token: string; expiresAt: Date } {
  const ttlMs = parseTtlToMs(env.ACCESS_TOKEN_TTL);
  const token = signAccessToken({
    sub: String(user._id),
    email: user.email,
    role: user.role as AdminRole,
    ver: user.tokenVersion,
  });
  return { token, expiresAt: new Date(Date.now() + ttlMs) };
}

async function issueRefreshToken(
  userId: string,
  meta: RequestMeta,
): Promise<{ raw: string; expiresAt: Date }> {
  const raw = randomToken(48);
  const expiresAt = new Date(Date.now() + parseTtlToMs(env.REFRESH_TOKEN_TTL));
  await RefreshTokenModel.create({
    userId,
    tokenHash: sha256Hex(raw),
    expiresAt,
    userAgent: meta.userAgent.slice(0, 300),
    ipHash: hashIp(meta.ip),
  });
  return { raw, expiresAt };
}

export interface LoginResult {
  principal: AdminPrincipal;
  tokens: SessionTokens;
}

/**
 * Password sign-in with per-account lockout.
 * The failure message is identical for a wrong password and an unknown account so the
 * endpoint cannot be used to enumerate admin emails.
 */
export async function loginWithPassword(
  email: string,
  password: string,
  meta: RequestMeta,
): Promise<LoginResult> {
  await ensureDB();
  const genericFailure = AppError.unauthorized('Email or password is incorrect');

  const account = await AdminUserModel.findOne({ email: email.toLowerCase().trim() }).select(
    '+passwordHash',
  );

  if (!account) {
    // Burn a comparable amount of time so response latency does not reveal account existence.
    await bcrypt.compare(password, '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin');
    await recordAudit({
      actorEmail: email,
      action: 'auth.login',
      outcome: 'failure',
      meta,
      detail: { reason: 'unknown_account' },
    });
    throw genericFailure;
  }

  if (account.lockedUntil && account.lockedUntil > new Date()) {
    const minutes = Math.max(1, Math.ceil((account.lockedUntil.getTime() - Date.now()) / 60_000));
    await recordAudit({
      actorId: String(account._id),
      actorEmail: account.email,
      action: 'auth.login',
      outcome: 'failure',
      meta,
      detail: { reason: 'locked' },
    });
    throw AppError.forbidden(`Too many failed attempts. Try again in ${minutes} minute(s).`);
  }

  if (!account.active) {
    await recordAudit({
      actorId: String(account._id),
      actorEmail: account.email,
      action: 'auth.login',
      outcome: 'failure',
      meta,
      detail: { reason: 'inactive' },
    });
    throw AppError.forbidden('This account has been disabled');
  }

  const matches = await verifyPassword(password, account.passwordHash);
  if (!matches) {
    const failedLoginCount = account.failedLoginCount + 1;
    const shouldLock = failedLoginCount >= env.LOGIN_LOCKOUT_THRESHOLD;
    await AdminUserModel.updateOne(
      { _id: account._id },
      {
        failedLoginCount: shouldLock ? 0 : failedLoginCount,
        lockedUntil: shouldLock
          ? new Date(Date.now() + env.LOGIN_LOCKOUT_MINUTES * 60_000)
          : account.lockedUntil,
      },
    );
    await recordAudit({
      actorId: String(account._id),
      actorEmail: account.email,
      action: 'auth.login',
      outcome: 'failure',
      meta,
      detail: { reason: 'bad_password', attempt: failedLoginCount, locked: shouldLock },
    });
    throw shouldLock
      ? AppError.forbidden(
          `Too many failed attempts. This account is locked for ${env.LOGIN_LOCKOUT_MINUTES} minutes.`,
        )
      : genericFailure;
  }

  await AdminUserModel.updateOne(
    { _id: account._id },
    { failedLoginCount: 0, lockedUntil: null, lastLogin: new Date() },
  );

  const { token: accessToken } = issueAccessToken(account);
  const refresh = await issueRefreshToken(String(account._id), meta);
  const csrfToken = randomToken(16);

  await recordAudit({
    actorId: String(account._id),
    actorEmail: account.email,
    action: 'auth.login',
    outcome: 'success',
    meta,
  });

  return {
    principal: {
      sub: String(account._id),
      userId: String(account._id),
      email: account.email,
      role: account.role as AdminRole,
      ver: account.tokenVersion,
    },
    tokens: { accessToken, refreshToken: refresh.raw, csrfToken },
  };
}

/**
 * Refresh-token rotation. Presenting a token that was already rotated away means the
 * token leaked, so every session for that account is revoked immediately.
 */
export async function rotateRefreshToken(
  rawToken: string,
  meta: RequestMeta,
): Promise<LoginResult> {
  await ensureDB();
  const tokenHash = sha256Hex(rawToken);
  const record = await RefreshTokenModel.findOne({ tokenHash });
  if (!record) throw AppError.unauthorized('Your session has expired');

  if (record.revokedAt) {
    await RefreshTokenModel.updateMany(
      { userId: record.userId, revokedAt: null },
      { revokedAt: new Date() },
    );
    await AdminUserModel.updateOne({ _id: record.userId }, { $inc: { tokenVersion: 1 } });
    await recordAudit({
      actorId: String(record.userId),
      action: 'auth.refresh_reuse',
      outcome: 'failure',
      meta,
    });
    throw AppError.unauthorized('Session reuse detected. Sign in again.');
  }

  if (record.expiresAt.getTime() < Date.now()) {
    throw AppError.unauthorized('Your session has expired');
  }

  const account = await AdminUserModel.findById(record.userId);
  if (!account || !account.active) throw AppError.unauthorized('This account is no longer active');

  const next = await issueRefreshToken(String(account._id), meta);
  record.revokedAt = new Date();
  record.replacedByHash = sha256Hex(next.raw);
  await record.save();

  const { token: accessToken } = issueAccessToken(account);
  const csrfToken = randomToken(16);

  return {
    principal: {
      sub: String(account._id),
      userId: String(account._id),
      email: account.email,
      role: account.role as AdminRole,
      ver: account.tokenVersion,
    },
    tokens: { accessToken, refreshToken: next.raw, csrfToken },
  };
}

export async function revokeRefreshToken(rawToken: string): Promise<void> {
  await ensureDB();
  await RefreshTokenModel.updateOne(
    { tokenHash: sha256Hex(rawToken), revokedAt: null },
    { revokedAt: new Date() },
  );
}

/** Sign out everywhere: bumping tokenVersion invalidates every issued access token. */
export async function revokeAllSessions(userId: string): Promise<void> {
  await ensureDB();
  await RefreshTokenModel.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() });
  await AdminUserModel.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}

function cookieBase(overrides: CookieOptions = {}): CookieOptions {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    ...overrides,
  };
}

/**
 * The access and refresh cookies are HttpOnly; the CSRF cookie must be readable by the
 * admin bundle so it can echo the value in the X-CSRF-Token header.
 */
export function setAuthCookies(res: Response, tokens: SessionTokens): void {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, cookieBase({ maxAge: parseTtlToMs(env.ACCESS_TOKEN_TTL) }));
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, cookieBase({ maxAge: parseTtlToMs(env.REFRESH_TOKEN_TTL) }));
  res.cookie(
    CSRF_COOKIE,
    tokens.csrfToken,
    cookieBase({ httpOnly: false, maxAge: parseTtlToMs(env.REFRESH_TOKEN_TTL) }),
  );
}

export function clearAuthCookies(res: Response): void {
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, CSRF_COOKIE]) {
    res.clearCookie(name, cookieBase({ httpOnly: name !== CSRF_COOKIE }));
  }
}
