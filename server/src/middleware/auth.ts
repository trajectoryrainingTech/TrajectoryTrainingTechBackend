import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/errors';
import { logger } from '../config/logger';
import { ensureDB } from '../db/connect';
import { AdminUserModel } from '../models/identity';
import type { AdminRole } from '@trajectory/shared';

export const ACCESS_COOKIE = 'trajectory_at';
export const REFRESH_COOKIE = 'trajectory_rt';
export const CSRF_COOKIE = 'trajectory_csrf';
export const CSRF_HEADER = 'x-csrf-token';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: AdminRole;
  /** Compared against the account record so tokens can be revoked server-side. */
  ver: number;
}

export interface AdminPrincipal extends AccessTokenPayload {
  userId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      admin?: AdminPrincipal;
    }
  }
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'],
    issuer: 'trajectory-api',
    audience: 'trajectory-admin',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  // Pin the algorithm: accepting `none` or an HS/RS confusion is a classic JWT hole.
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
    issuer: 'trajectory-api',
    audience: 'trajectory-admin',
  }) as AccessTokenPayload;
}

/**
 * Authenticates an admin from the HttpOnly access cookie.
 * The account is re-read so a revoked or locked account stops working immediately
 * rather than at token expiry.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[ACCESS_COOKIE] as string | undefined;
    if (!token) throw AppError.unauthorized();

    let payload: AccessTokenPayload;
    try {
      payload = verifyAccessToken(token);
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new AppError(401, 'TOKEN_EXPIRED', 'Your session has expired');
      }
      throw AppError.unauthorized('Your session is not valid');
    }

    await ensureDB();
    const account = await AdminUserModel.findById(payload.sub).lean();
    if (!account || !account.active) throw AppError.unauthorized('This account is no longer active');
    if (account.tokenVersion !== payload.ver) {
      throw AppError.unauthorized('Your session was signed out on another device');
    }
    if (account.lockedUntil && account.lockedUntil > new Date()) {
      throw AppError.forbidden('This account is temporarily locked');
    }

    req.admin = {
      ...payload,
      userId: String(account._id),
      email: account.email,
      role: account.role as AdminRole,
    };
    next();
  } catch (error) {
    next(error);
  }
}

/** Role gate. Owners can do everything, editors manage content, viewers only read. */
export function requireRole(...roles: AdminRole[]): RequestHandler {
  return (req, _res, next) => {
    const admin = req.admin;
    if (!admin) {
      next(AppError.unauthorized());
      return;
    }
    if (roles.length > 0 && !roles.includes(admin.role)) {
      logger.warn({ email: admin.email, role: admin.role }, 'Blocked by role gate');
      next(AppError.forbidden());
      return;
    }
    next();
  };
}

/**
 * Double-submit CSRF check for state-changing requests.
 * The cookie is readable by the admin bundle; the header must match it, which a
 * cross-site form post cannot achieve.
 */
export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  const cookieValue = req.cookies?.[CSRF_COOKIE] as string | undefined;
  const headerValue = req.get(CSRF_HEADER);
  if (!cookieValue || !headerValue || cookieValue !== headerValue) {
    next(new AppError(403, 'CSRF_FAILED', 'Your form session expired. Reload the page and retry.'));
    return;
  }
  next();
}

/** Owner-only destructive operations. */
export const requireOwner = requireRole('owner');
/** Content editing: owners and editors. */
export const requireEditor = requireRole('owner', 'editor');
