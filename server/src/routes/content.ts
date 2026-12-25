import { Router } from 'express';
import { asyncHandler } from '../utils/http';
import { AppError } from '../utils/errors';
import { apiLimiter } from '../middleware/rateLimit';
import { programDomainSchema, programTrackSchema } from '@trajectory/shared';
import type { ProgramDomain, ProgramTrack } from '@trajectory/shared';
import {
  getPublicPage,
  getPublicProgram,
  getPublicSettings,
  listPublicPrograms,
  listPublicTestimonials,
} from '../services/publicService';

/**
 * Public content reads for the storefront. No authentication, no CSRF — these are the
 * pages a visitor, a crawler and the Next.js renderer all fetch. Only published records
 * are ever returned.
 */
export const contentRouter = Router();

// Public reads are cheap but crawlable; the shared permissive budget caps a runaway scraper.
contentRouter.use(apiLimiter);

function asTrack(raw: unknown): ProgramTrack | undefined {
  const parsed = programTrackSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

function asDomain(raw: unknown): ProgramDomain | undefined {
  const parsed = programDomainSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

contentRouter.get(
  '/pages/:slug',
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await getPublicPage(String(req.params.slug)) });
  }),
);

contentRouter.get(
  '/programs',
  asyncHandler(async (req, res) => {
    const data = await listPublicPrograms({
      track: asTrack(req.query.track),
      domain: asDomain(req.query.domain),
    });
    res.json({ ok: true, data });
  }),
);

contentRouter.get(
  '/programs/:slug',
  asyncHandler(async (req, res) => {
    const program = await getPublicProgram(String(req.params.slug));
    if (!program) throw AppError.notFound('No program is published under that address');
    res.json({ ok: true, data: program });
  }),
);

contentRouter.get(
  '/testimonials',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 6, 1), 24);
    res.json({ ok: true, data: await listPublicTestimonials(limit) });
  }),
);

contentRouter.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await getPublicSettings() });
  }),
);
