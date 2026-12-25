import { Router } from 'express';
import { asyncHandler, clientIp } from '../utils/http';
import { parseOrThrow } from '../middleware/errorHandler';
import { inquiryLimiter } from '../middleware/rateLimit';
import { createInquiry } from '../services/publicService';
import { inquirySchema } from '@trajectory/shared';

/**
 * Public inquiry intake. Rate-limited per address and protected by a honeypot field, but
 * deliberately not CSRF-guarded: it is a cross-origin public form, not an admin action.
 */
export const inquiriesRouter = Router();

inquiriesRouter.post(
  '/',
  inquiryLimiter,
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;

    // Honeypot: a real visitor never fills a field they cannot see. Answer as if it
    // succeeded so a bot gets no signal, but write nothing.
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      res.status(201).json({ ok: true, data: { id: 'ignored', createdAt: new Date().toISOString() } });
      return;
    }

    const input = parseOrThrow(inquirySchema, body, 'That inquiry could not be read');
    const result = await createInquiry(input, {
      ip: clientIp(req),
      userAgent: req.get('user-agent') ?? '',
    });
    res.status(201).json({ ok: true, data: result });
  }),
);
