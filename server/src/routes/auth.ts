import { Router } from 'express';
import { asyncHandler } from '../utils/http';
import { clientIp } from '../utils/http';
import { AppError } from '../utils/errors';
import { parseOrThrow } from '../middleware/errorHandler';
import { authLimiter, apiLimiter } from '../middleware/rateLimit';
import { authenticate, requireCsrf, REFRESH_COOKIE } from '../middleware/auth';
import {
  clearAuthCookies,
  loginWithPassword,
  revokeAllSessions,
  revokeRefreshToken,
  rotateRefreshToken,
  setAuthCookies,
  type RequestMeta,
} from '../services/authService';
import { loginSchema } from '@trajectory/shared';

/**
 * Admin authentication. Cookies are HttpOnly; the CSRF cookie is the one exception so the
 * admin bundle can echo it back in the X-CSRF-Token header.
 */
export const authRouter = Router();

function meta(req: Parameters<typeof clientIp>[0]): RequestMeta {
  return { ip: clientIp(req), userAgent: req.get('user-agent') ?? '' };
}

authRouter.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = parseOrThrow(loginSchema, req.body, 'Enter your email and password');
    const { principal, tokens } = await loginWithPassword(email, password, meta(req));
    setAuthCookies(res, tokens);
    res.json({
      ok: true,
      data: {
        admin: { id: principal.userId, email: principal.email, role: principal.role },
      },
    });
  }),
);

authRouter.post(
  '/refresh',
  apiLimiter,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!raw) throw AppError.unauthorized('Your session has expired');
    const { principal, tokens } = await rotateRefreshToken(raw, meta(req));
    setAuthCookies(res, tokens);
    res.json({
      ok: true,
      data: { admin: { id: principal.userId, email: principal.email, role: principal.role } },
    });
  }),
);

authRouter.post(
  '/logout',
  requireCsrf,
  asyncHandler(async (req, res) => {
    const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (raw) await revokeRefreshToken(raw);
    clearAuthCookies(res);
    res.json({ ok: true, data: { signedOut: true } });
  }),
);

/** Sign out of every device: bumps tokenVersion so existing access tokens stop working too. */
authRouter.post(
  '/logout-all',
  authenticate,
  requireCsrf,
  asyncHandler(async (req, res) => {
    await revokeAllSessions(req.admin!.userId);
    clearAuthCookies(res);
    res.json({ ok: true, data: { signedOut: true, scope: 'all' } });
  }),
);

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const admin = req.admin!;
    res.json({
      ok: true,
      data: { admin: { id: admin.userId, email: admin.email, role: admin.role } },
    });
  }),
);
