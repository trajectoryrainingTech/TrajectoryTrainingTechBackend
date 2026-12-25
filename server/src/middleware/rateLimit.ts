import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

/**
 * Three budgets: a broad one for the whole API, a tight one for sign-in, and a
 * permissive one for the public read endpoints the site renders on every request.
 */
export const apiLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    ok: false,
    error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' },
  },
});

export const authLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  // Successful sign-ins should not eat the budget; only failed attempts count.
  skipSuccessfulRequests: true,
  message: {
    ok: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many sign-in attempts from this address. Wait a few minutes and try again.',
    },
  },
});

export const inquiryLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 6,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    ok: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'You have already sent several inquiries. We will reply to those first.',
    },
  },
});
