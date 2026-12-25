import { Router } from 'express';
import { asyncHandler, clientIp } from '../utils/http';
import { AppError } from '../utils/errors';
import { parseOrThrow } from '../middleware/errorHandler';
import { authenticate, requireCsrf, requireEditor } from '../middleware/auth';
import { recordAudit } from '../services/authService';
import {
  discardDraftToPublished,
  getPageDetail,
  listPages,
  listVersions,
  publishPage,
  rollbackToVersion,
  updatePageDraft,
} from '../services/contentService';
import { pageUpdateSchema } from '@trajectory/shared';

/**
 * Admin content API. Everything here requires an authenticated admin; writes additionally
 * require the editor role and a CSRF token, and every mutation is written to the audit log.
 */
export const adminContentRouter = Router();

adminContentRouter.use(authenticate);

adminContentRouter.get(
  '/pages',
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await listPages() });
  }),
);

adminContentRouter.get(
  '/pages/:slug',
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await getPageDetail(String(req.params.slug)) });
  }),
);

adminContentRouter.get(
  '/pages/:slug/versions',
  asyncHandler(async (req, res) => {
    res.json({ ok: true, data: await listVersions(String(req.params.slug)) });
  }),
);

adminContentRouter.patch(
  '/pages/:slug',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const patch = parseOrThrow(pageUpdateSchema, req.body, 'That page change could not be read');
    const page = await updatePageDraft(slug, patch);
    res.json({ ok: true, data: page });
  }),
);

adminContentRouter.post(
  '/pages/:slug/publish',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 200) : '';
    const result = await publishPage(slug, req.admin!.email, note);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'page.publish',
      entityType: 'page',
      entityId: slug,
      meta: { ip: clientIp(req), userAgent: req.get('user-agent') ?? '' },
      detail: { revision: result.page.revision },
    });
    res.json({ ok: true, data: result });
  }),
);

adminContentRouter.post(
  '/pages/:slug/rollback',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const versionId = String(req.body?.versionId ?? '');
    if (!versionId) throw AppError.badRequest('Choose a version to restore');
    const page = await rollbackToVersion(slug, versionId);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'page.rollback',
      entityType: 'page',
      entityId: slug,
      meta: { ip: clientIp(req), userAgent: req.get('user-agent') ?? '' },
      detail: { versionId },
    });
    res.json({ ok: true, data: page });
  }),
);

adminContentRouter.post(
  '/pages/:slug/discard',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const page = await discardDraftToPublished(slug);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'page.discard_draft',
      entityType: 'page',
      entityId: slug,
      meta: { ip: clientIp(req), userAgent: req.get('user-agent') ?? '' },
    });
    res.json({ ok: true, data: page });
  }),
);
