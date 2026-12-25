import { Router } from 'express';
import { asyncHandler, clientIp } from '../utils/http';
import { parseOrThrow } from '../middleware/errorHandler';
import { authenticate, requireCsrf, requireEditor } from '../middleware/auth';
import { recordAudit } from '../services/authService';
import {
  createBacklink,
  createCitation,
  createIndexationNote,
  deleteBacklink,
  deleteCitation,
  deleteIndexationNote,
  getOffPageOverview,
  getSeoPageDetail,
  listBacklinks,
  listCitations,
  listIndexationNotes,
  listSeoPages,
  revalidatePaths,
  updateBacklink,
  updateCitation,
  updateIndexationNote,
  updateSeoPage,
} from '../services/seoService';
import {
  backlinkSchema,
  backlinkUpdateSchema,
  directoryCitationSchema,
  directoryCitationUpdateSchema,
  indexationNoteSchema,
  indexationNoteUpdateSchema,
  revalidateRequestSchema,
  seoPageUpdateSchema,
} from '@trajectory/shared';

/**
 * Deep SEO admin API (Phase 6).
 *
 * Every route sits behind an authenticated admin; writes additionally require the editor
 * role and a CSRF token, and each mutation is written to the audit log. The analyzer behind
 * these endpoints is deterministic — the same draft always returns the same score.
 */
export const adminSeoRouter = Router();

adminSeoRouter.use(authenticate);

function auditMeta(req: Parameters<typeof clientIp>[0]) {
  return { ip: clientIp(req), userAgent: req.get('user-agent') ?? '' };
}

function asEntityType(raw: unknown): 'page' | 'program' {
  return raw === 'program' ? 'program' : 'page';
}

// ---------------------------------------------------------------------------
// On-page: page picker, detail with live score, save
// ---------------------------------------------------------------------------

adminSeoRouter.get(
  '/pages',
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await listSeoPages() });
  }),
);

adminSeoRouter.get(
  '/pages/:slug',
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const detail = await getSeoPageDetail(slug, asEntityType(req.query.type));
    res.json({ ok: true, data: detail });
  }),
);

adminSeoRouter.put(
  '/pages/:slug',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const patch = parseOrThrow(
      seoPageUpdateSchema,
      req.body,
      'That SEO change could not be read',
    );
    const detail = await updateSeoPage(slug, patch, req.admin!.email);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'seo.page_update',
      entityType: 'seo_page',
      entityId: slug,
      meta: auditMeta(req),
      detail: {
        revision: detail.revision,
        score: detail.analysis.score,
        fields: Object.keys(patch),
      },
    });
    res.json({ ok: true, data: detail });
  }),
);

// ---------------------------------------------------------------------------
// On-demand revalidation
// ---------------------------------------------------------------------------

adminSeoRouter.post(
  '/revalidate',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const input = parseOrThrow(
      revalidateRequestSchema,
      req.body,
      'Those paths could not be read',
    );
    const result = await revalidatePaths(input.paths);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'seo.revalidate',
      entityType: 'seo_revalidate',
      entityId: input.paths.join(','),
      meta: auditMeta(req),
      detail: { paths: input.paths },
    });
    res.json({ ok: true, data: result });
  }),
);

// ---------------------------------------------------------------------------
// Off-page: aggregate overview + backlinks + citations + indexation notes
// ---------------------------------------------------------------------------

adminSeoRouter.get(
  '/off-page',
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await getOffPageOverview() });
  }),
);

adminSeoRouter.get(
  '/backlinks',
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await listBacklinks() });
  }),
);

adminSeoRouter.post(
  '/backlinks',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const input = parseOrThrow(backlinkSchema, req.body, 'That backlink could not be read');
    const record = await createBacklink(input);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'seo.backlink_create',
      entityType: 'seo_backlink',
      entityId: record.id,
      meta: auditMeta(req),
      detail: { sourceUrl: record.sourceUrl, targetUrl: record.targetUrl },
    });
    res.status(201).json({ ok: true, data: record });
  }),
);

adminSeoRouter.patch(
  '/backlinks/:id',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const patch = parseOrThrow(
      backlinkUpdateSchema,
      req.body,
      'That backlink change could not be read',
    );
    const record = await updateBacklink(id, patch);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'seo.backlink_update',
      entityType: 'seo_backlink',
      entityId: id,
      meta: auditMeta(req),
      detail: { fields: Object.keys(patch) },
    });
    res.json({ ok: true, data: record });
  }),
);

adminSeoRouter.delete(
  '/backlinks/:id',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const result = await deleteBacklink(id);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'seo.backlink_delete',
      entityType: 'seo_backlink',
      entityId: id,
      meta: auditMeta(req),
    });
    res.json({ ok: true, data: result });
  }),
);

adminSeoRouter.get(
  '/citations',
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await listCitations() });
  }),
);

adminSeoRouter.post(
  '/citations',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const input = parseOrThrow(
      directoryCitationSchema,
      req.body,
      'That citation could not be read',
    );
    const record = await createCitation(input);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'seo.citation_create',
      entityType: 'seo_citation',
      entityId: record.id,
      meta: auditMeta(req),
      detail: { name: record.name, category: record.category },
    });
    res.status(201).json({ ok: true, data: record });
  }),
);

adminSeoRouter.patch(
  '/citations/:id',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const patch = parseOrThrow(
      directoryCitationUpdateSchema,
      req.body,
      'That citation change could not be read',
    );
    const record = await updateCitation(id, patch);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'seo.citation_update',
      entityType: 'seo_citation',
      entityId: id,
      meta: auditMeta(req),
      detail: { fields: Object.keys(patch) },
    });
    res.json({ ok: true, data: record });
  }),
);

adminSeoRouter.delete(
  '/citations/:id',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const result = await deleteCitation(id);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'seo.citation_delete',
      entityType: 'seo_citation',
      entityId: id,
      meta: auditMeta(req),
    });
    res.json({ ok: true, data: result });
  }),
);

adminSeoRouter.get(
  '/indexation',
  asyncHandler(async (_req, res) => {
    res.json({ ok: true, data: await listIndexationNotes() });
  }),
);

adminSeoRouter.post(
  '/indexation',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const input = parseOrThrow(
      indexationNoteSchema,
      req.body,
      'That indexation note could not be read',
    );
    const record = await createIndexationNote(input);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'seo.indexation_create',
      entityType: 'seo_indexation',
      entityId: record.id,
      meta: auditMeta(req),
      detail: { label: record.label, channel: record.channel },
    });
    res.status(201).json({ ok: true, data: record });
  }),
);

adminSeoRouter.patch(
  '/indexation/:id',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const patch = parseOrThrow(
      indexationNoteUpdateSchema,
      req.body,
      'That indexation change could not be read',
    );
    const record = await updateIndexationNote(id, patch);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'seo.indexation_update',
      entityType: 'seo_indexation',
      entityId: id,
      meta: auditMeta(req),
      detail: { fields: Object.keys(patch) },
    });
    res.json({ ok: true, data: record });
  }),
);

adminSeoRouter.delete(
  '/indexation/:id',
  requireEditor,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const result = await deleteIndexationNote(id);
    await recordAudit({
      actorId: req.admin!.userId,
      actorEmail: req.admin!.email,
      action: 'seo.indexation_delete',
      entityType: 'seo_indexation',
      entityId: id,
      meta: auditMeta(req),
    });
    res.json({ ok: true, data: result });
  }),
);
